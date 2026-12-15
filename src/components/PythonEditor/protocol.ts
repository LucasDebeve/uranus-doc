/**
 * Messages échangés entre la page et le Web Worker qui exécute Python.
 * Partagé par runtime.ts (page) et python.worker.ts (worker).
 */

export type OutputStream = 'stdout' | 'stderr' | 'stdin';

/** Erreur Python levée par le code de l'élève (décrite par runner.py). */
export type PythonError = {
  /** Nom de l'exception : « NameError »… */
  type: string;
  /** Noms de ses classes parentes (pour retrouver une explication : UnboundLocalError → NameError). */
  bases: string[];
  message: string;
  /** Ligne du code de l'élève, si l'erreur vient de son code. */
  line: number | null;
  /** Traceback limité au code de l'élève (sans les lignes internes). */
  traceback: string;
  /** L'erreur vient du code caché (`prelude`) : c'est le cours qui est en cause, pas l'élève. */
  inPrelude: boolean;
};

export type TestResult = {
  expr: string;
  ok: boolean;
  /** Valeurs comparées (repr Python) pour un test de la forme `a == b`. */
  got?: string;
  expected?: string;
  /** Exception levée pendant le test. */
  error?: string;
};

/** État des variables après l'exécution d'une instruction du code de l'élève. */
export type TraceStep = {
  /** Ligne exécutée. */
  line: number;
  /** Fonction en cours d'exécution, null au niveau principal du programme. */
  scope: string | null;
  /** Variables visibles dans cette portée après l'instruction (repr Python, abrégée). */
  values: Record<string, string>;
  /** Texte affiché par l'instruction. */
  output: string;
};

export type TraceTable = {
  steps: TraceStep[];
  /** Le programme a exécuté trop d'instructions : seules les premières sont suivies. */
  truncated: boolean;
};

export type RunResult = {
  error: PythonError | null;
  /** null si aucun test, ou si le code a levé une erreur (les tests ne sont alors pas lancés). */
  tests: TestResult[] | null;
  /** Le programme a été interrompu (bouton « Arrêter » ou délai dépassé). */
  interrupted: boolean;
  /** Tableau de suivi des variables, si demandé (même si le programme a levé une erreur). */
  trace: TraceTable | null;
};

export type RunRequest = {
  code: string;
  prelude: string;
  tests: readonly string[];
  /** Lignes lues successivement par input(). */
  stdin: readonly string[];
  /** Enregistre le tableau de suivi des variables. */
  trace: boolean;
};

export type ToWorker =
  | {type: 'init'; indexURL: string; interruptBuffer: Uint8Array | null}
  | ({type: 'run'; id: number} & RunRequest);

export type FromWorker =
  | {type: 'ready'}
  | {type: 'init-error'; message: string}
  | {type: 'output'; id: number; stream: OutputStream; text: string}
  | {type: 'result'; id: number; result: RunResult; durationMs: number};
