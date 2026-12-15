import React, {useLayoutEffect, useRef, type ReactNode} from 'react';
import clsx from 'clsx';
import {explainError} from './errors';
import type {PythonError, TestResult} from './protocol';
import type {RunState} from './runState';
import Trace from './Trace';
import styles from './styles.module.css';

type Props = {
  state: RunState;
  /** Place le curseur de l'éditeur sur la ligne de l'erreur. */
  onGoToLine: (line: number) => void;
  /** Variables du tableau de suivi (par défaut : toutes). */
  traceColumns?: readonly string[];
};

/** Distance (px) au bas de la console en deçà de laquelle on suit la sortie au fil de l'eau. */
const STICK_TO_BOTTOM_PX = 24;

function Console({state}: {state: RunState}): ReactNode {
  const ref = useRef<HTMLPreElement>(null);
  const stickToBottom = useRef(true);

  // Suit la sortie, sauf si l'élève a remonté la console pour relire.
  useLayoutEffect(() => {
    const element = ref.current;
    if (element && stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [state.output]);

  return (
    <pre
      ref={ref}
      className={styles.console}
      // Focusable : la console défile au clavier quand elle est longue.
      tabIndex={0}
      aria-label="Sortie du programme"
      onScroll={(e) => {
        const el = e.currentTarget;
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_TO_BOTTOM_PX;
      }}>
      {state.output.map((segment, index) => (
        <span key={index} className={styles[segment.stream]}>
          {segment.text}
        </span>
      ))}
      {state.truncated && <span className={styles.notice}>{'\n'}… sortie tronquée (trop longue).</span>}
    </pre>
  );
}

function ErrorHelp({error, onGoToLine}: {error: PythonError; onGoToLine: (line: number) => void}): ReactNode {
  const explanation = explainError(error);
  const {line} = error;
  return (
    <div className={clsx(styles.panel, styles.panelError)}>
      {/* Focusable : le message défile horizontalement s'il est large. */}
      <pre className={styles.traceback} tabIndex={0} aria-label="Message d’erreur de Python">
        {error.traceback}
      </pre>
      {error.inPrelude ? (
        <p className={styles.panelText}>
          L’erreur vient du code préparé pour l’exercice, pas du vôtre : signalez-la à votre enseignant.
        </p>
      ) : (
        <>
          {explanation && <p className={styles.panelText}>{explanation}</p>}
          {line !== null && (
            <button type="button" className={styles.linkButton} onClick={() => onGoToLine(line)}>
              Aller à la ligne {line}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Tests({tests}: {tests: TestResult[]}): ReactNode {
  const passed = tests.filter((test) => test.ok).length;
  const allPassed = passed === tests.length;
  return (
    <div className={clsx(styles.panel, allPassed ? styles.panelOk : styles.panelError)}>
      <p className={styles.panelTitle}>
        {allPassed ? 'Tous les tests sont réussis' : 'Tests'} : {passed} / {tests.length}
      </p>
      <ul className={styles.tests}>
        {tests.map((test, index) => (
          <li key={index} className={test.ok ? styles.testOk : styles.testKo}>
            <span className={styles.testIcon} aria-hidden="true">
              {test.ok ? '✓' : '✗'}
            </span>
            <span className={styles.testBody}>
              <span className={styles.visuallyHidden}>{test.ok ? 'Réussi : ' : 'Échoué : '}</span>
              <code>{test.expr}</code>
              {!test.ok && test.error && <span className={styles.testDetail}>a levé {test.error}</span>}
              {!test.ok && !test.error && test.got !== undefined && (
                <span className={styles.testDetail}>
                  obtenu <code>{test.got}</code>, attendu <code>{test.expected}</code>
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Résultat de la dernière exécution : affichages, erreur expliquée, tests, suivi des variables. */
export default function Output({state, onGoToLine, traceColumns}: Props): ReactNode {
  const outcome = state.outcome?.kind === 'finished' ? state.outcome : null;
  const error = outcome?.result.error ?? null;
  const tests = outcome?.result.tests ?? null;
  const trace = outcome?.result.trace ?? null;
  const hasOutput = state.output.length > 0;
  // Rien d'affiché, ni erreur, ni test : on rappelle print() (oubli fréquent).
  const silent = outcome && !hasOutput && !error && !tests && !trace;

  if (state.phase === 'idle' && !state.outcome) return null;

  return (
    <div className={styles.output} data-pdf="masquer">
      {(hasOutput || state.phase !== 'idle') && <Console state={state} />}
      {silent && <p className={styles.silent}>Le programme n’a rien affiché. Pour voir un résultat, utilisez print().</p>}
      {error && <ErrorHelp error={error} onGoToLine={onGoToLine} />}
      {tests && <Tests tests={tests} />}
      {trace && <Trace trace={trace} columns={traceColumns} onGoToLine={onGoToLine} />}
    </div>
  );
}
