import type {OutputStream} from './protocol';
import type {RunOutcome} from './runtime';

/** Au-delà, la sortie est tronquée (un print dans une boucle infinie ne fige pas la page). */
export const MAX_OUTPUT_CHARS = 100_000;

export type OutputSegment = {stream: OutputStream; text: string};

export type RunState = {
  /** waiting : chargement de Python ou file d'attente ; running : le code s'exécute. */
  phase: 'idle' | 'waiting' | 'running';
  output: OutputSegment[];
  outputSize: number;
  truncated: boolean;
  outcome: RunOutcome | null;
};

export type RunAction =
  | {type: 'start'}
  | {type: 'running'}
  | {type: 'output'; stream: OutputStream; text: string}
  | {type: 'done'; outcome: RunOutcome};

export const INITIAL_RUN_STATE: RunState = {phase: 'idle', output: [], outputSize: 0, truncated: false, outcome: null};

function appendOutput(state: RunState, stream: OutputStream, text: string): RunState {
  if (state.truncated) return state;
  const room = MAX_OUTPUT_CHARS - state.outputSize;
  const kept = text.length > room ? text.slice(0, room) : text;
  const last = state.output.at(-1);
  // Les morceaux consécutifs d'un même flux sont fusionnés (moins d'éléments à afficher).
  const output =
    last && last.stream === stream
      ? [...state.output.slice(0, -1), {stream, text: last.text + kept}]
      : [...state.output, {stream, text: kept}];
  return {...state, output, outputSize: state.outputSize + kept.length, truncated: kept.length < text.length};
}

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'start':
      return {...INITIAL_RUN_STATE, phase: 'waiting'};
    case 'running':
      return {...state, phase: 'running'};
    case 'output':
      return appendOutput(state, action.stream, action.text);
    case 'done':
      return {...state, phase: 'idle', outcome: action.outcome};
  }
}

const seconds = new Intl.NumberFormat('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

export function formatDuration(ms: number): string {
  return ms < 10 ? 'moins de 0,01 s' : `${seconds.format(ms / 1000)} s`;
}

/** Résumé d'une ligne, affiché sous l'éditeur et lu par les lecteurs d'écran. */
export function statusMessage(state: RunState, loading: boolean, timeoutSeconds: number): string {
  if (state.phase === 'waiting') {
    return loading ? 'Chargement de Python… (environ 12 Mo, la première fois seulement)' : 'En attente de l’éditeur précédent…';
  }
  if (state.phase === 'running') return 'Exécution en cours…';

  const outcome = state.outcome;
  if (!outcome) return '';
  switch (outcome.kind) {
    case 'stopped':
      return 'Programme arrêté.';
    case 'timeout':
      return `Programme arrêté au bout de ${timeoutSeconds} s : il ne se termine pas (boucle infinie ?).`;
    case 'load-error':
      return 'Impossible de charger Python. Vérifiez la connexion à Internet, puis réessayez.';
    case 'finished': {
      const {error, tests} = outcome.result;
      if (error) {
        if (error.inPrelude) return `Erreur dans le code préparé pour l’exercice (${error.type}).`;
        return error.line !== null ? `Erreur ligne ${error.line} : ${error.type}.` : `Erreur : ${error.type}.`;
      }
      if (tests) {
        const passed = tests.filter((test) => test.ok).length;
        return passed === tests.length
          ? `Tous les tests sont réussis (${passed} sur ${tests.length}).`
          : `Tests : ${passed} réussi${passed > 1 ? 's' : ''} sur ${tests.length}.`;
      }
      return `Programme terminé en ${formatDuration(outcome.durationMs)}.`;
    }
  }
}
