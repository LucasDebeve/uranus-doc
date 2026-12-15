/**
 * Web Worker qui exécute Python (Pyodide) en dehors de la page : un programme long ou une boucle
 * infinie ne bloque pas l'affichage, et la page peut l'arrêter (voir runtime.ts).
 */
import type {PyodideAPI} from 'pyodide';
import type {FromWorker, OutputStream, RunResult, ToWorker} from './protocol';
import RUNNER from './runner.py';

// Types minimaux du contexte d'un worker (la bibliothèque « WebWorker » de TypeScript entre
// en conflit avec « DOM », utilisée par le reste du site).
type WorkerScope = {
  postMessage(message: FromWorker): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<ToWorker>) => void): void;
};
const scope = self as unknown as WorkerScope;

/** Délai maximal entre deux envois de sortie à la page pendant une exécution. */
const FLUSH_INTERVAL_MS = 40;
/** Taille au-delà de laquelle la sortie est envoyée sans attendre. */
const FLUSH_SIZE = 8_192;

let pyodide: PyodideAPI | null = null;
let interruptBuffer: Uint8Array | null = null;
let currentRun: {id: number; stdin: string[]} | null = null;

/* ---------- Sortie : regroupée pour ne pas envoyer un message par caractère ---------- */

let pending: {stream: OutputStream; text: string} | null = null;
let lastFlush = 0;

function flush(): void {
  if (pending && pending.text && currentRun) {
    scope.postMessage({type: 'output', id: currentRun.id, stream: pending.stream, text: pending.text});
  }
  pending = null;
  lastFlush = performance.now();
}

function emit(stream: OutputStream, text: string): void {
  if (!text) return;
  // Changement de flux : on envoie d'abord ce qui précède, pour garder l'ordre d'affichage.
  if (pending && pending.stream !== stream) flush();
  pending ??= {stream, text: ''};
  pending.text += text;
  // Pendant l'exécution, le worker est occupé : seuls ces envois au fil de l'eau sont possibles.
  if (pending.text.length >= FLUSH_SIZE || performance.now() - lastFlush >= FLUSH_INTERVAL_MS) flush();
}

function writer(stream: 'stdout' | 'stderr') {
  const decoder = new TextDecoder();
  return {
    isatty: false,
    write(buffer: Uint8Array): number {
      emit(stream, decoder.decode(buffer, {stream: true}));
      return buffer.length;
    },
  };
}

/* ---------- Chargement ---------- */

async function init(indexURL: string, buffer: Uint8Array | null): Promise<void> {
  // Chargé depuis le site à l'exécution, et non intégré au bundle (webpackIgnore).
  // Pyodide exige un worker de type module (voir runtime.ts).
  const {loadPyodide} = (await import(/* webpackIgnore: true */ `${indexURL}pyodide.mjs`)) as typeof import('pyodide');
  const py = await loadPyodide({indexURL});

  py.setStdout(writer('stdout'));
  py.setStderr(writer('stderr'));
  py.setStdin({
    stdin: () => {
      const line = currentRun?.stdin.shift();
      if (line === undefined) return null; // Plus d'entrée : input() lève EOFError.
      emit('stdin', `${line}\n`);
      return line;
    },
  });
  if (buffer) py.setInterruptBuffer(buffer);
  py.runPython(RUNNER);

  pyodide = py;
  interruptBuffer = buffer;
}

/* ---------- Exécution ---------- */

function run(message: Extract<ToWorker, {type: 'run'}>): void {
  if (!pyodide) throw new Error('Python n’est pas chargé.');
  currentRun = {id: message.id, stdin: [...message.stdin]};
  if (interruptBuffer) interruptBuffer[0] = 0;
  lastFlush = performance.now();

  const runner = pyodide.globals.get('uranus_run') as (
    code: string,
    prelude: string,
    tests: string,
    trace: boolean,
  ) => string;
  const start = performance.now();
  let result: RunResult;
  try {
    const json = runner(message.code, message.prelude, JSON.stringify(message.tests), message.trace);
    result = JSON.parse(json) as RunResult;
  } finally {
    flush();
    currentRun = null;
  }
  scope.postMessage({type: 'result', id: message.id, result, durationMs: performance.now() - start});
}

scope.addEventListener('message', (event) => {
  const message = event.data;
  if (message.type === 'init') {
    init(message.indexURL, message.interruptBuffer).then(
      () => scope.postMessage({type: 'ready'}),
      (error: unknown) => scope.postMessage({type: 'init-error', message: String(error)}),
    );
  } else if (message.type === 'run') {
    run(message);
  }
});
