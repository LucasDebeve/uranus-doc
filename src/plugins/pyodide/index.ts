import {copyFile, mkdir, readdir, rm, stat} from 'node:fs/promises';
import path from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';
import {PLUGIN_NAME, type PyodideGlobalData} from './shared';

/**
 * Pyodide (Python compilé en WebAssembly) servi par le site lui-même, sans service tiers.
 *
 * Les fichiers utiles du paquet npm `pyodide` sont copiés dans `PYODIDE_STATIC_DIR`, déclaré dans
 * `staticDirectories` (docusaurus.config.ts) : ils sont donc servis par `pnpm start` comme par le build,
 * à l'adresse `/pyodide/<version>/` (la version dans l'adresse permet une mise en cache longue).
 *
 * Le plugin permet aussi d'importer un fichier `.py` comme texte (code Python exécuté par l'éditeur),
 * et corrige la compilation des Web Workers (voir configureWebpack).
 * Utilisé par src/components/PythonEditor.
 */

/** Dossier statique généré (non versionné : `.docusaurus` est ignoré par git et recréé au besoin). */
export const PYODIDE_STATIC_DIR = '.docusaurus/uranus-pyodide';

/** Fichiers nécessaires au chargement de Python (sans les paquets optionnels : numpy, matplotlib…). */
const FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

async function copyIfChanged(from: string, to: string): Promise<void> {
  const [source, target] = await Promise.all([stat(from), stat(to).catch(() => undefined)]);
  if (target && target.size === source.size && target.mtimeMs >= source.mtimeMs) return;
  await copyFile(from, to);
}

export default function pyodidePlugin(context: LoadContext): Plugin<void> {
  const packageDir = path.dirname(require.resolve('pyodide/package.json'));
  const {version} = require('pyodide/package.json') as {version: string};
  const rootDir = path.join(context.siteDir, PYODIDE_STATIC_DIR, 'pyodide');

  return {
    name: PLUGIN_NAME,

    async loadContent() {
      const targetDir = path.join(rootDir, version);
      await mkdir(targetDir, {recursive: true});
      await Promise.all(FILES.map((file) => copyIfChanged(path.join(packageDir, file), path.join(targetDir, file))));

      // Rien d'autre n'est publié : ni les fichiers devenus inutiles, ni les anciennes versions de Pyodide.
      const [files, versions] = await Promise.all([readdir(targetDir), readdir(rootDir)]);
      await Promise.all([
        ...files.filter((f) => !FILES.includes(f)).map((f) => rm(path.join(targetDir, f), {force: true})),
        ...versions.filter((v) => v !== version).map((v) => rm(path.join(rootDir, v), {recursive: true, force: true})),
      ]);
    },

    async contentLoaded({actions}) {
      const data: PyodideGlobalData = {indexURL: `${context.baseUrl}pyodide/${version}/`, version};
      actions.setGlobalData(data);
    },

    configureWebpack(_config, isServer) {
      return {
        module: {
          // `import RUNNER from './runner.py'` donne le contenu du fichier sous forme de texte.
          rules: [{test: /\.py$/, type: 'asset/source'}],
          // `new ModuleWorker(new URL('./x.worker.ts', import.meta.url))` est compilé comme un Web Worker,
          // ouvert en type module (voir src/components/PythonEditor/moduleWorker.ts) ; '...' : syntaxes par défaut.
          parser: isServer ? {} : {javascript: {worker: ['ModuleWorker from ./moduleWorker', '...']}},
        },
        plugins: isServer
          ? [
              // Les Web Workers ne s'exécutent jamais au rendu serveur : inutile (et source d'avertissements)
              // de les compiler pour lui.
              {
                apply(compiler) {
                  new compiler.webpack.IgnorePlugin({resourceRegExp: /\.worker\.ts$/}).apply(compiler);
                },
              },
            ]
          : [
              /**
               * Docusaurus ajoute à chaque chunk qui embarque un runtime webpack, Web Workers compris, une
               * fonction `__webpack_require__.gca` (ChunkAssetPlugin). Un worker entièrement intégré à la
               * compilation n'a pas de `__webpack_require__` : « __webpack_require__ is not defined » au
               * démarrage du worker. On demande donc à webpack les éléments du runtime que cette fonction utilise.
               */
              {
                apply(compiler) {
                  const {RuntimeGlobals} = compiler.webpack;
                  compiler.hooks.thisCompilation.tap('uranus-worker-runtime', (compilation) => {
                    compilation.hooks.additionalTreeRuntimeRequirements.tap('uranus-worker-runtime', (_chunk, requirements) => {
                      requirements.add(RuntimeGlobals.require);
                      requirements.add(RuntimeGlobals.publicPath);
                      requirements.add(RuntimeGlobals.getChunkScriptFilename);
                    });
                  });
                },
              },
            ],
      };
    },
  };
}
