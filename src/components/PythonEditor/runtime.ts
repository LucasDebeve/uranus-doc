/**
 * Côté page : un seul Web Worker Python, partagé par tous les éditeurs de la page.
 *
 * - Python n'est chargé qu'à la première demande (environ 12 Mo, mis en cache par le navigateur).
 * - Les exécutions passent l'une après l'autre (file d'attente).
 * - Arrêt : interruption propre (KeyboardInterrupt) si le navigateur le permet, sinon le worker est
 *   détruit et Python sera rechargé (depuis le cache) à la prochaine exécution.
 */
import {ModuleWorker} from './moduleWorker';
import type {FromWorker, OutputStream, RunRequest, RunResult, ToWorker} from './protocol';

export type RuntimeStatus = 'idle' | 'loading' | 'ready' | 'error';

export type RunOutcome =
  | {kind: 'finished'; result: RunResult; durationMs: number}
  | {kind: 'stopped'}
  | {kind: 'timeout'}
  | {kind: 'load-error'; message: string};

export type RunHandle = {
  done: Promise<RunOutcome>;
  /** Arrête l'exécution (ou la retire de la file d'attente). */
  stop: () => void;
};

type RunOptions = {
  /** Durée maximale de l'exécution, chargement de Python non compris. */
  timeoutMs: number;
  onOutput: (stream: OutputStream, text: string) => void;
  /** Appelé quand l'exécution commence vraiment (après le chargement et la file d'attente). */
  onStart?: () => void;
};

type ActiveRun = {
  id: number;
  options: RunOptions;
  resolve: (outcome: RunOutcome) => void;
  /** Raison de l'arrêt demandé, pour distinguer « Arrêter » et délai dépassé. */
  stopReason: 'stopped' | 'timeout' | null;
};

/** Délai laissé à l'interruption propre avant de détruire le worker. */
const INTERRUPT_GRACE_MS = 1_000;

class PythonRuntime {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private interruptBuffer: Uint8Array | null = null;
  private active: ActiveRun | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private nextId = 1;
  private status: RuntimeStatus = 'idle';
  private readonly listeners = new Set<() => void>();

  /* ---------- État observable (useSyncExternalStore) ---------- */

  getStatus = (): RuntimeStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setStatus(status: RuntimeStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }

  /* ---------- Chargement ---------- */

  /** Charge Python (une seule fois) ; sans effet s'il est déjà chargé ou en cours de chargement. */
  load(indexURL: string): Promise<void> {
    if (this.ready) return this.ready;

    const worker = new ModuleWorker(new URL('./python.worker.ts', import.meta.url), {name: 'python'});
    // Interruption propre : possible seulement si la page est « isolée » (en-têtes COOP/COEP).
    this.interruptBuffer = globalThis.crossOriginIsolated ? new Uint8Array(new SharedArrayBuffer(1)) : null;
    this.worker = worker;
    this.setStatus('loading');

    const ready = new Promise<void>((resolve, reject) => {
      worker.addEventListener('message', (event: MessageEvent<FromWorker>) => {
        const message = event.data;
        if (message.type === 'ready') resolve();
        else if (message.type === 'init-error') reject(new Error(message.message));
        else this.handleRunMessage(message);
      });
      worker.addEventListener('error', (event) => reject(new Error(event.message || 'Erreur du worker Python.')));
    });

    const init: ToWorker = {type: 'init', indexURL: new URL(indexURL, window.location.href).href, interruptBuffer: this.interruptBuffer};
    worker.postMessage(init);

    this.ready = ready.then(
      () => this.setStatus('ready'),
      (error: unknown) => {
        // Échec (connexion coupée…) : on repart de zéro pour permettre un nouvel essai.
        this.dispose();
        this.setStatus('error');
        throw error;
      },
    );
    return this.ready;
  }

  private dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.interruptBuffer = null;
  }

  /* ---------- Exécution ---------- */

  run(indexURL: string, request: RunRequest, options: RunOptions): RunHandle {
    let cancelled = false;
    let run: ActiveRun | null = null;
    let resolveDone!: (outcome: RunOutcome) => void;
    const done = new Promise<RunOutcome>((resolve) => (resolveDone = resolve));

    const execute = async (): Promise<void> => {
      if (cancelled) return resolveDone({kind: 'stopped'});
      try {
        await this.load(indexURL);
      } catch (error) {
        return resolveDone({kind: 'load-error', message: String(error)});
      }
      if (cancelled || !this.worker) return resolveDone({kind: 'stopped'});

      let resolveFinished!: (outcome: RunOutcome) => void;
      const finished = new Promise<RunOutcome>((resolve) => (resolveFinished = resolve));
      const current: ActiveRun = {id: this.nextId++, options, resolve: resolveFinished, stopReason: null};
      run = current;
      this.active = current;
      options.onStart?.();
      const timer = window.setTimeout(() => this.interrupt(current, 'timeout'), options.timeoutMs);

      const message: ToWorker = {type: 'run', id: current.id, ...request};
      this.worker.postMessage(message);
      const outcome = await finished;
      window.clearTimeout(timer);
      if (this.active === current) this.active = null;
      resolveDone(outcome);
    };

    this.queue = this.queue.then(execute, execute);

    return {
      done,
      stop: () => {
        cancelled = true;
        if (run) this.interrupt(run, 'stopped');
        // Pas encore commencée (chargement, file d'attente) : arrêt immédiat, sans attendre.
        else resolveDone({kind: 'stopped'});
      },
    };
  }

  private handleRunMessage(message: Extract<FromWorker, {type: 'output' | 'result'}>): void {
    const run = this.active;
    if (!run || run.id !== message.id) return;
    if (message.type === 'output') {
      run.options.onOutput(message.stream, message.text);
    } else if (message.result.interrupted && run.stopReason) {
      run.resolve({kind: run.stopReason});
    } else {
      run.resolve({kind: 'finished', result: message.result, durationMs: message.durationMs});
    }
  }

  private interrupt(run: ActiveRun, reason: 'stopped' | 'timeout'): void {
    if (this.active !== run || run.stopReason) return;
    run.stopReason = reason;

    const kill = () => {
      if (this.active !== run) return; // Interruption propre réussie entre-temps.
      this.dispose();
      this.setStatus('idle');
      this.active = null;
      run.resolve({kind: reason});
    };

    if (this.interruptBuffer) {
      this.interruptBuffer[0] = 2; // SIGINT : Python lève KeyboardInterrupt.
      window.setTimeout(kill, INTERRUPT_GRACE_MS);
    } else {
      kill();
    }
  }
}

/** Instance partagée par les éditeurs de la page (rien n'est créé avant le premier chargement). */
export const pythonRuntime = new PythonRuntime();
