/**
 * Web Worker de type module, exigé par Pyodide.
 *
 * webpack compile `new Worker(new URL('./x.ts', import.meta.url))`, mais force un worker classique
 * (le site n'est pas compilé en modules ES). `new ModuleWorker(new URL(…))` est déclaré comme syntaxe
 * de worker dans src/plugins/pyodide (`parser.javascript.worker` : « ModuleWorker from ./moduleWorker ») :
 * webpack compile le fichier comme un worker, et ce constructeur l'ouvre en type module.
 * Le nom et le chemin d'import doivent rester ceux déclarés dans le plugin.
 */

// Au rendu serveur, `Worker` n'existe pas : ce module y est importé, mais jamais utilisé.
const WorkerBase = (typeof Worker === 'undefined' ? class {} : Worker) as typeof Worker;

export class ModuleWorker extends WorkerBase {
  constructor(url: URL, options?: WorkerOptions) {
    super(url, {...options, type: 'module'});
  }
}
