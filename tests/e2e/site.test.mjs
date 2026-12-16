/**
 * Tests de bout en bout du site construit (dossier build/) dans un vrai navigateur (Chromium, via
 * Puppeteer, déjà utilisé pour l'export PDF).
 *
 *   pnpm build && pnpm test:e2e
 *
 * Vérifie ce qu'un build réussi ne garantit pas : que chaque page s'affiche sans erreur dans le
 * navigateur (hydratation React, scripts), et que l'éditeur Python exécute réellement du code
 * (Web Worker, Pyodide servi par le site).
 */
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {after, before, describe, test} from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const SITE_DIR = fileURLToPath(new URL('../../', import.meta.url));
const BUILD_DIR = `${SITE_DIR}build`;
/** Pages ouvertes en même temps pour le tour du site. */
const CONCURRENCY = 4;
/** Premier chargement de Python compris (environ 12 Mo, servis en local). */
const PYTHON_TIMEOUT_MS = 60_000;
const SERVER_TIMEOUT_MS = 30_000;

/* ---------- Serveur du site construit ---------- */

/** Un port libre de la machine. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** Lance `docusaurus serve` (mêmes règles d'adresses que l'hébergement) et attend qu'il réponde. */
async function startServer() {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(
    process.execPath,
    [`${SITE_DIR}node_modules/@docusaurus/core/bin/docusaurus.mjs`, 'serve', '--port', String(port), '--host', '127.0.0.1', '--no-open'],
    {cwd: SITE_DIR, stdio: ['ignore', 'ignore', 'inherit']},
  );
  const deadline = Date.now() + SERVER_TIMEOUT_MS;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`docusaurus serve s'est arrêté (code ${child.exitCode}).`);
    try {
      if ((await fetch(origin)).ok) return {origin, stop: () => child.kill()};
    } catch {
      // Pas encore prêt.
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`docusaurus serve ne répond pas après ${SERVER_TIMEOUT_MS / 1000} s.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** Chemins de toutes les pages du site, d'après le plan du site généré au build. */
function sitePaths() {
  const sitemap = readFileSync(`${BUILD_DIR}/sitemap.xml`, 'utf8');
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
}

/* ---------- Navigateur ---------- */

let server;
let browser;

before(async () => {
  assert.ok(existsSync(`${BUILD_DIR}/sitemap.xml`), 'Site non construit : lancer « pnpm build » avant ces tests.');
  server = await startServer();
  browser = await puppeteer.launch({
    // Sur les machines d'intégration continue (GitHub Actions), le bac à sable de Chrome n'est pas disponible.
    args: process.env.CI ? ['--no-sandbox'] : [],
  });
});

after(async () => {
  await browser?.close();
  server?.stop();
});

/**
 * Ouvre une page en relevant ses erreurs : exceptions, messages d'erreur de la console
 * (dont les erreurs d'hydratation de React) et ressources introuvables.
 */
async function openPage(path) {
  const page = await browser.newPage();
  await page.setViewport({width: 1100, height: 900});
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(server.origin + path, {waitUntil: 'networkidle0'});
  return {page, errors};
}

/** Première ligne d'une erreur, sans le préfixe de Docusaurus ni le lien d'aide de React. */
function summarize(error) {
  return error
    .split('\n')[0]
    .replace(/^Docusaurus React Root onRecoverableError: (Error: )?/, '')
    .replace(/; visit https:\/\/react\.dev\/errors\/.*$/, '')
    .slice(0, 200);
}

/* ---------- Tests ---------- */

test('chaque page s’affiche sans erreur dans le navigateur', async () => {
  const paths = sitePaths();
  assert.ok(paths.length > 0, 'Plan du site vide.');
  const failures = [];
  let next = 0;

  const worker = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      const {page, errors} = await openPage(path);
      await page.close();
      if (errors.length > 0) failures.push({path, error: summarize(errors[0]), count: errors.length});
    }
  };
  await Promise.all(Array.from({length: CONCURRENCY}, worker));

  // Erreur React minifiée (#418…) : causes fréquentes dans la section « Tests » du README.
  const report = failures
    .sort((a, b) => a.path.localeCompare(b.path))
    .map(({path, error, count}) => `  ${path} : ${error}${count > 1 ? ` (+ ${count - 1} autre(s))` : ''}`);
  assert.equal(failures.length, 0, `Erreurs sur ${failures.length} page(s) sur ${paths.length} :\n${report.join('\n')}`);
});

test('survoler un diagramme Mermaid ne provoque pas d’erreur', async () => {
  // Régression : « tooltipElem.transition is not a function » (voir src/clientModules/d3Transition.ts).
  const path = sitePaths().find((p) => /\/intelligence-artificielle\/introduction\/$/.test(p));
  assert.ok(path, 'Page d’introduction à l’IA introuvable dans le plan du site.');
  const {page, errors} = await openPage(path);
  try {
    await page.waitForSelector('.docusaurus-mermaid-container g.node');
    const nodes = await page.$$('.docusaurus-mermaid-container g.node');
    for (const node of nodes.slice(0, 5)) {
      await node.scrollIntoView();
      await node.hover();
    }
    await page.mouse.move(0, 0); // Quitter le dernier nœud : déclenche aussi l'événement mouseout.
    assert.deepEqual(errors.map(summarize), []);
  } finally {
    await page.close();
  }
});

describe('éditeur Python', () => {
  let page;
  let editor;

  /** Clique sur « Exécuter » et attend un message d'état qui correspond à `expected`. */
  async function run(expected) {
    await editor.$eval('button[title^="Exécuter"]', (button) => button.click());
    await page.waitForFunction(
      (section, source) => new RegExp(source).test(section.querySelector('[role=status]').textContent),
      {timeout: PYTHON_TIMEOUT_MS},
      editor,
      expected.source,
    );
  }

  before(async () => {
    // Cours sur les boucles de l'année en cours : premier éditeur, avec tableau de suivi (i, somme).
    const path = sitePaths().find((p) => /\/conditions-boucles\/boucles\/$/.test(p));
    assert.ok(path, 'Page du cours sur les boucles introuvable dans le plan du site.');
    ({page} = await openPage(path));
    editor = await page.waitForSelector('section:has(.cm-editor)');
  });

  after(() => page?.close());

  test('exécute le code et affiche le tableau de suivi des variables', async () => {
    await run(/^Programme terminé/);
    const output = await editor.$eval('pre[aria-label="Sortie du programme"]', (pre) => pre.textContent);
    assert.equal(output, '15\n');

    // Une ligne par instruction : somme = 0, puis 5 tours (for + corps), la sortie du for, print.
    const rows = await editor.$$eval('table tbody tr', (trs) =>
      trs.map((tr) => [...tr.children].map((cell) => cell.textContent)),
    );
    assert.equal(rows.length, 13);
    assert.deepEqual(rows.at(-1), ['13', '4', '5', '15', '15']);
  });

  test('explique une erreur et désigne sa ligne', async () => {
    await editor.$eval('.cm-content', (content) => content.focus());
    await page.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control');
    await page.keyboard.press('a');
    await page.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control');
    await page.keyboard.type('x = 1\nprint(y)');

    await run(/^Erreur ligne 2 : NameError/);
    const help = await editor.$eval('[aria-label="Message d’erreur de Python"]', (pre) => pre.parentElement.textContent);
    assert.match(help, /NameError: name 'y' is not defined/);
    assert.match(help, /Aller à la ligne 2/);
  });
});
