import React, {
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import {useLocation} from '@docusaurus/router';
import {usePluginData} from '@docusaurus/useGlobalData';
import {PLUGIN_NAME, type PyodideGlobalData} from '@site/src/plugins/pyodide/shared';
import type {EditorHandle} from './editor';
import Output from './Output';
import {INITIAL_RUN_STATE, runReducer, statusMessage} from './runState';
import {pythonRuntime, type RunHandle, type RuntimeStatus} from './runtime';
import {draftKey, readDraft, writeDraft} from './storage';
import styles from './styles.module.css';

export type PythonEditorProps = {
  /** Code de départ : un bloc ```python placé entre les balises (le plus simple dans un .mdx). */
  children?: ReactNode;
  /** Code de départ, à la place de `children`. */
  code?: string;
  /** Titre affiché au-dessus de l'éditeur. Par défaut : aucun. */
  title?: string;
  /** Code exécuté avant celui de l'élève, sans être affiché (imports, fonctions fournies…). */
  prelude?: string;
  /**
   * Tests lancés après le code, s'il s'exécute sans erreur. Chaque test est une expression Python :
   * `"aire(2, 3) == 6"` (le résultat obtenu est affiché en cas d'échec) ou une condition `"x > 0"`.
   * Les flottants sont comparés avec une tolérance. Par défaut : aucun.
   */
  tests?: readonly string[];
  /**
   * Valeurs lues par input(), une par ligne. Par défaut, la zone « Entrées » apparaît dès que le code
   * contient input(), vide.
   */
  inputs?: readonly string[];
  /**
   * Affiche, après l'exécution, le tableau de suivi des variables : leur valeur après chaque
   * instruction. `true` suit toutes les variables ; une liste (`['i', 'somme']`) choisit les
   * colonnes et leur ordre. Limité aux 500 premières étapes. Par défaut : false.
   */
  trace?: boolean | readonly string[];
  /** Durée maximale d'une exécution, en secondes. Par défaut : 10. */
  timeout?: number;
  /** Code en lecture seule (exemple à exécuter sans le modifier). Par défaut : false. */
  readOnly?: boolean;
  /** Numéros de ligne. Par défaut : true. */
  lineNumbers?: boolean;
  /** Hauteur maximale de l'éditeur en lignes (au-delà, il défile). Par défaut : 20. */
  maxLines?: number;
  /** Exécute le code dès que l'éditeur apparaît à l'écran. Par défaut : false. */
  autoRun?: boolean;
  /** Garde le code modifié par l'élève sur son appareil. Par défaut : true. */
  persist?: boolean;
  /** Identifiant du brouillon, si deux éditeurs d'une même page ont le même code de départ. */
  id?: string;
  className?: string;
};

const NO_TESTS: readonly string[] = [];
const COPY_NOTICE_MS = 2_500;
const DRAFT_SAVE_DELAY_MS = 400;
const INPUT_CALL = /\binput\s*\(/;

/** Texte brut d'un contenu MDX (le bloc de code placé entre les balises). */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{children?: ReactNode}>(node)) return textOf(node.props.children);
  return '';
}

/** Lignes de la zone « Entrées » (une dernière ligne vide n'est pas une entrée). */
function splitInputs(text: string): string[] {
  return text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/);
}

function Icon({d}: {d: string}): ReactNode {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

const ICON_RUN = 'M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z';
const ICON_STOP = 'M6 6h12v12H6z';
const ICON_RESET =
  'M12 5a7 7 0 1 1-6.93 8h2.02A5 5 0 1 0 12 7v3L7.5 6 12 2v3z';
const ICON_COPY =
  'M8 3h10a2 2 0 0 1 2 2v12h-2V5H8V3zm-3 4h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v11h10V9H5z';

const STATUS_LABELS: Record<RuntimeStatus, string | null> = {
  idle: null,
  loading: 'Python se charge…',
  ready: 'Python prêt',
  error: 'Python indisponible',
};

/**
 * Éditeur Python exécuté dans la page (Pyodide, dans un Web Worker).
 *
 * Usage minimal dans un .mdx (lignes vides obligatoires autour du bloc) :
 *
 * <PythonEditor>
 *
 * ```python
 * print("Bonjour")
 * ```
 *
 * </PythonEditor>
 */
export default function PythonEditor({
  children,
  code,
  title,
  prelude = '',
  tests = NO_TESTS,
  inputs,
  trace = false,
  timeout = 10,
  readOnly = false,
  lineNumbers = true,
  maxLines = 20,
  autoRun = false,
  persist = true,
  id,
  className,
}: PythonEditorProps): ReactNode {
  const initialCode = useMemo(() => (code ?? textOf(children)).replace(/\s+$/, ''), [code, children]);
  const {indexURL} = usePluginData(PLUGIN_NAME) as PyodideGlobalData;
  const {pathname} = useLocation();
  const storageKey = persist ? draftKey(pathname, initialCode, id) : null;

  const runtimeStatus = useSyncExternalStore(pythonRuntime.subscribe, pythonRuntime.getStatus, () => 'idle' as const);
  const [run, dispatch] = useReducer(runReducer, INITIAL_RUN_STATE);
  const [currentCode, setCurrentCode] = useState(initialCode);
  const [editorReady, setEditorReady] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [stdin, setStdin] = useState(() => (inputs ?? []).join('\n'));
  const [notice, setNotice] = useState<string | null>(null);
  // Touche de commande affichée (⌘ sur Mac) ; « Ctrl » au rendu serveur.
  const [modifier, setModifier] = useState('Ctrl');
  const shortcut = `${modifier} + Entrée`;

  const rootRef = useRef<HTMLElement>(null);
  const editorHostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorHandle | null>(null);
  const handleRef = useRef<RunHandle | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);
  const titleId = useId();
  const stdinId = useId();
  const hintId = useId();

  const busy = run.phase !== 'idle';
  const showInputs = inputs !== undefined || INPUT_CALL.test(currentCode);

  const preload = useCallback(() => {
    // L'échec éventuel est affiché par l'indicateur d'état ; il sera retenté à l'exécution.
    pythonRuntime.load(indexURL).catch(() => undefined);
  }, [indexURL]);

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), COPY_NOTICE_MS);
  }, []);

  const execute = useCallback(() => {
    if (handleRef.current) return;
    const editor = editorRef.current;
    editor?.showErrorLine(null);
    dispatch({type: 'start'});

    const handle = pythonRuntime.run(
      indexURL,
      {code: editor?.getCode() ?? initialCode, prelude, tests, stdin: splitInputs(stdin), trace: trace !== false},
      {
        timeoutMs: timeout * 1000,
        onStart: () => dispatch({type: 'running'}),
        onOutput: (stream, text) => dispatch({type: 'output', stream, text}),
      },
    );
    handleRef.current = handle;
    void handle.done.then((outcome) => {
      handleRef.current = null;
      dispatch({type: 'done', outcome});
      if (outcome.kind === 'finished' && outcome.result.error && !outcome.result.error.inPrelude) {
        editorRef.current?.showErrorLine(outcome.result.error.line);
      }
    });
  }, [indexURL, initialCode, prelude, tests, stdin, trace, timeout]);

  const stop = useCallback(() => handleRef.current?.stop(), []);

  // L'éditeur appelle toujours la dernière version de ces fonctions (sans être recréé).
  const callbacks = useRef({execute, preload});
  useEffect(() => {
    callbacks.current = {execute, preload};
  }, [execute, preload]);

  /* ---------- Éditeur (CodeMirror, chargé à la demande) ---------- */

  useEffect(() => {
    const host = editorHostRef.current;
    if (!host) return undefined;
    let disposed = false;
    const draft = storageKey ? readDraft(storageKey) : null;

    void import('./editor').then(({createEditor}) => {
      if (disposed) return;
      editorRef.current = createEditor({
        parent: host,
        doc: draft ?? initialCode,
        readOnly,
        lineNumbers,
        label: title ? `Code Python : ${title}` : 'Code Python',
        describedBy: hintId,
        onRun: () => callbacks.current.execute(),
        onFocus: () => callbacks.current.preload(),
        onChange: (value) => {
          setCurrentCode(value);
          if (!storageKey) return;
          window.clearTimeout(saveTimer.current);
          saveTimer.current = window.setTimeout(() => writeDraft(storageKey, value, initialCode), DRAFT_SAVE_DELAY_MS);
        },
      });
      setCurrentCode(draft ?? initialCode);
      setDraftRestored(draft !== null && draft !== initialCode);
      setEditorReady(true);
    });

    return () => {
      disposed = true;
      // Dernière modification pas encore enregistrée : on l'enregistre maintenant.
      if (saveTimer.current !== undefined && storageKey && editorRef.current) {
        window.clearTimeout(saveTimer.current);
        writeDraft(storageKey, editorRef.current.getCode(), initialCode);
      }
      editorRef.current?.destroy();
      editorRef.current = null;
      setEditorReady(false);
    };
  }, [initialCode, storageKey, readOnly, lineNumbers, title, hintId]);

  /* ---------- Effets divers ---------- */

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setModifier('⌘');
    return () => {
      window.clearTimeout(noticeTimer.current);
      handleRef.current?.stop(); // Page quittée pendant une exécution.
    };
  }, []);

  // Exécution automatique, une fois, quand l'éditeur arrive à l'écran.
  useEffect(() => {
    const root = rootRef.current;
    if (!autoRun || !editorReady || !root) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        callbacks.current.execute();
      }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [autoRun, editorReady]);

  /* ---------- Actions ---------- */

  const reset = () => {
    editorRef.current?.setCode(initialCode);
    editorRef.current?.focus();
    setDraftRestored(false);
    flash(`Code d’origine rétabli (${modifier} + Z pour annuler).`);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(editorRef.current?.getCode() ?? initialCode);
      flash('Code copié.');
    } catch {
      flash('La copie a échoué : sélectionnez le code puis copiez-le.');
    }
  };

  const loading = runtimeStatus === 'loading';
  const status = statusMessage(run, loading, timeout);
  const runtimeLabel = STATUS_LABELS[runtimeStatus];

  return (
    <section
      ref={rootRef}
      className={clsx(styles.editor, className)}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : 'Éditeur Python'}>
      <header className={styles.header}>
        <span className={styles.kicker}>Python</span>
        {title && (
          <span className={styles.title} id={titleId}>
            {title}
          </span>
        )}
        {runtimeLabel && (
          <span className={clsx(styles.runtime, styles[`runtime-${runtimeStatus}`])} data-pdf="masquer">
            {runtimeLabel}
          </span>
        )}
      </header>

      <div
        className={styles.code}
        style={{'--py-max-height': `calc(${maxLines} * 1.6em + 1.5rem)`} as CSSProperties}
        onPointerEnter={preload}>
        {/* Avant le chargement de l'éditeur (et sans JavaScript) : le code, lisible. */}
        {!editorReady && (
          <pre className={styles.fallback} aria-label="Code Python">
            <code>{initialCode}</code>
          </pre>
        )}
        <div ref={editorHostRef} className={styles.host} />
      </div>
      <p id={hintId} className={styles.visuallyHidden}>
        {readOnly ? 'Code en lecture seule.' : 'Tab indente le code ; Échap puis Tab sort de l’éditeur.'} {shortcut} exécute
        le code.
      </p>

      {showInputs && (
        <div className={styles.inputs} data-pdf="masquer">
          <label htmlFor={stdinId} className={styles.inputsLabel}>
            Entrées <span className={styles.inputsHint}>une valeur par ligne, lues par input()</span>
          </label>
          <textarea
            id={stdinId}
            className={styles.inputsField}
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            rows={Math.min(Math.max(splitInputs(stdin).length, 2), 6)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
          />
        </div>
      )}

      <div className={styles.toolbar} data-pdf="masquer">
        <button
          type="button"
          className={clsx(styles.button, busy ? styles.stopButton : styles.runButton)}
          onClick={busy ? stop : execute}
          onPointerEnter={preload}
          onFocus={preload}
          aria-keyshortcuts={busy ? undefined : 'Control+Enter Meta+Enter'}
          title={busy ? 'Arrêter le programme' : `Exécuter (${shortcut})`}>
          {busy && loading ? <span className={styles.spinner} aria-hidden="true" /> : <Icon d={busy ? ICON_STOP : ICON_RUN} />}
          {busy ? 'Arrêter' : 'Exécuter'}
        </button>
        <span className={styles.shortcut} aria-hidden="true">
          {shortcut}
        </span>

        <span className={styles.spacer} />

        {draftRestored && <span className={styles.draft}>Votre version précédente a été restaurée.</span>}
        {!readOnly && (
          <button
            type="button"
            className={styles.button}
            onClick={reset}
            disabled={!editorReady || currentCode === initialCode}
            title="Revenir au code d’origine">
            <Icon d={ICON_RESET} />
            Réinitialiser
          </button>
        )}
        <button type="button" className={styles.button} onClick={copy} disabled={!editorReady}>
          <Icon d={ICON_COPY} />
          Copier
        </button>
      </div>

      <Output
        state={run}
        onGoToLine={(line) => editorRef.current?.goToLine(line)}
        traceColumns={Array.isArray(trace) ? trace : undefined}
      />

      {/* Toujours présente : les lecteurs d'écran annoncent le résultat de chaque exécution. */}
      <p className={clsx(styles.status, !status && !notice && styles.statusEmpty)} role="status" data-pdf="masquer">
        {notice ?? status}
      </p>
    </section>
  );
}
