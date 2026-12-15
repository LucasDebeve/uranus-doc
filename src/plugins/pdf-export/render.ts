import {createServer, type Server} from 'node:http';
import {mkdir, readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import type {Browser} from 'puppeteer';

export type Course = {title: string; permalink: string; pdfPath: string};

type RenderOptions = {
  outDir: string;
  baseUrl: string;
  siteTitle: string;
  siteUrl: string;
  courses: Course[];
  corrections: boolean;
  concurrency: number;
};

/** Mise en page propre au PDF, ajoutée à chaque page après son chargement. */
const PDF_CSS = path.join(__dirname, 'pdf.css');

/** Format du papier et marges (la place pour l'en-tête et le pied de page est dans les marges). */
const PAPER = {format: 'A4', margin: {top: '16mm', bottom: '16mm', left: '14mm', right: '14mm'}} as const;

export async function renderPdfs(options: RenderOptions): Promise<void> {
  const {outDir, baseUrl, courses, concurrency} = options;
  const start = Date.now();
  console.log(`[pdf] Génération de ${courses.length} PDF…`);

  const server = await serveStatic(outDir, baseUrl);
  const origin = `http://127.0.0.1:${(server.address() as {port: number}).port}`;
  const {default: puppeteer} = await import('puppeteer');
  const browser = await puppeteer.launch({
    // Sur les machines d'intégration continue (GitHub Actions), le bac à sable de Chrome n'est pas disponible.
    args: process.env.CI ? ['--no-sandbox'] : [],
  });

  const queue = [...courses];
  const failures: string[] = [];
  try {
    await Promise.all(
      Array.from({length: Math.max(1, concurrency)}, async () => {
        for (let course = queue.shift(); course; course = queue.shift()) {
          try {
            await renderCourse(browser, origin, course, options);
          } catch (error) {
            failures.push(`${course.permalink} : ${(error as Error).message}`);
          }
        }
      }),
    );
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length > 0) {
    throw new Error(`[pdf] ${failures.length} PDF n'ont pas pu être générés :\n- ${failures.join('\n- ')}`);
  }
  console.log(`[pdf] ${courses.length} PDF générés en ${((Date.now() - start) / 1000).toFixed(1)} s.`);
}

async function renderCourse(browser: Browser, origin: string, course: Course, options: RenderOptions): Promise<void> {
  const page = await browser.newPage();
  try {
    // Pas de service worker (PWA) : il téléchargerait tout le site pour le hors-ligne à chaque page.
    await page.setBypassServiceWorker(true);
    // Thème clair, sans animation, avec les styles d'impression déjà présents dans le site.
    await page.evaluateOnNewDocument(() => localStorage.setItem('theme', 'light'));
    await page.emulateMediaFeatures([
      {name: 'prefers-color-scheme', value: 'light'},
      {name: 'prefers-reduced-motion', value: 'reduce'},
    ]);
    await page.emulateMediaType('print');

    const response = await page.goto(origin + course.permalink, {waitUntil: 'networkidle0', timeout: 60_000});
    if (!response?.ok()) throw new Error(`page introuvable (HTTP ${response?.status()})`);
    await page.addStyleTag({path: PDF_CSS});
    await page.evaluate(preparePage, options.corrections);

    // En-tête : le titre affiché sur la page (plus parlant que le titre court du menu).
    const heading = await page.$eval('article h1', (h1) => h1.textContent?.trim()).catch(() => undefined);

    const file = path.join(options.outDir, course.pdfPath.slice(options.baseUrl.length));
    await mkdir(path.dirname(file), {recursive: true});
    await page.pdf({
      path: file,
      ...PAPER,
      printBackground: true,
      // PDF balisé (lisible par les lecteurs d'écran) avec signets sur les titres.
      tagged: true,
      outline: true,
      displayHeaderFooter: true,
      headerTemplate: band(escapeHtml(heading || course.title), escapeHtml(options.siteTitle)),
      footerTemplate: band(
        escapeHtml(new URL(course.permalink, options.siteUrl).toString()),
        'Page <span class="pageNumber"></span> / <span class="totalPages"></span>',
      ),
    });
  } finally {
    await page.close();
  }
}

/** Exécuté dans la page : prépare le contenu avant l'export. */
async function preparePage(corrections: boolean): Promise<void> {
  const root = document.documentElement;
  root.setAttribute('data-theme', 'light');
  root.setAttribute('data-pdf-export', '');
  if (!corrections) root.setAttribute('data-pdf-corrections', 'masquer');

  // Déplie les blocs repliés (corrections comprises si elles sont gardées).
  document.querySelectorAll<HTMLElement>('details:not([open]) > summary').forEach((summary) => {
    const isCorrection = summary.parentElement?.getAttribute('data-type') === 'correction';
    if (corrections || !isCorrection) summary.click();
  });

  // Charge toutes les images, même celles prévues pour plus tard (loading="lazy").
  const images = Array.from(document.images);
  images.forEach((img) => (img.loading = 'eager'));
  await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  await document.fonts.ready;

  // Les diagrammes Mermaid sont dessinés dans le navigateur, un par un, après le chargement :
  // on attend que leur nombre ne bouge plus pendant 500 ms (5 s au plus).
  const countDiagrams = () => document.querySelectorAll('.docusaurus-mermaid-container svg').length;
  const deadline = Date.now() + 5_000;
  let count = countDiagrams();
  let stableSince = Date.now();
  while (Date.now() - stableSince < 500 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const next = countDiagrams();
    if (next !== count) {
      count = next;
      stableSince = Date.now();
    }
  }
}

/** En-tête / pied de page : un texte à gauche, un à droite. Chrome impose des styles en ligne. */
function band(left: string, right: string): string {
  return `<div style="width:100%;margin:0 14mm;display:flex;justify-content:space-between;gap:8mm;font-family:system-ui,sans-serif;font-size:8pt;color:#666"><span>${left}</span><span style="white-space:nowrap">${right}</span></div>`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/* ---------- Petit serveur pour le dossier build/ (le site a besoin d'adresses http://) ---------- */

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(outDir: string, baseUrl: string): Promise<Server> {
  const root = path.resolve(outDir);
  const server = createServer(async (req, res) => {
    let pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (pathname.startsWith(baseUrl)) pathname = `/${pathname.slice(baseUrl.length)}`;
    let file = path.join(root, pathname);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, {'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream'}).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}
