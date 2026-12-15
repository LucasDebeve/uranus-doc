import React, {useMemo, type ReactNode} from 'react';
import clsx from 'clsx';
import type {TraceStep, TraceTable} from './protocol';
import styles from './styles.module.css';

type Props = {
  trace: TraceTable;
  /** Variables à afficher, dans cet ordre. Par défaut : toutes, dans l'ordre de leur apparition. */
  columns?: readonly string[];
  onGoToLine: (line: number) => void;
};

type Cell = {value: string | undefined; changed: boolean};

/** Variables dans l'ordre où elles apparaissent pendant l'exécution. */
function variablesInOrder(steps: readonly TraceStep[]): string[] {
  const names = new Set<string>();
  for (const step of steps) for (const name of Object.keys(step.values)) names.add(name);
  return [...names];
}

/**
 * Cellules de chaque étape. Une valeur est « modifiée » si elle diffère de l'étape précédente
 * de la même portée (un appel de fonction ne rend pas « modifiées » les variables du programme).
 */
function buildCells(steps: readonly TraceStep[], columns: readonly string[]): Cell[][] {
  const previous = new Map<string | null, TraceStep>();
  return steps.map((step) => {
    const before = previous.get(step.scope);
    previous.set(step.scope, step);
    return columns.map((name) => {
      const value = step.values[name];
      return {value, changed: value !== undefined && value !== before?.values[name]};
    });
  });
}

/** Affichage d'une étape sur une ligne : les retours à la ligne sont signalés par ⏎. */
function formatOutput(text: string): string {
  return text.replace(/\n$/, '').replaceAll('\n', ' ⏎ ');
}

/** Tableau de suivi des variables : leur valeur après chaque instruction exécutée. */
export default function Trace({trace, columns, onGoToLine}: Props): ReactNode {
  const {steps, truncated} = trace;
  const names = useMemo(() => columns ?? variablesInOrder(steps), [columns, steps]);
  const cells = useMemo(() => buildCells(steps, names), [steps, names]);
  const showScope = steps.some((step) => step.scope !== null);
  const showOutput = steps.some((step) => step.output !== '');

  if (steps.length === 0 || names.length === 0) {
    return <p className={styles.silent}>Aucune variable à suivre.</p>;
  }

  return (
    <div className={styles.traceWrapper}>
      {/* Focusable : le tableau défile au clavier quand il est long ou large. */}
      <div className={styles.traceScroll} tabIndex={0} role="region" aria-label="Tableau de suivi des variables">
        <table className={styles.trace}>
          <caption className={styles.visuallyHidden}>
            Tableau de suivi des variables : valeur de chaque variable après chaque instruction exécutée.
          </caption>
          <thead>
            <tr>
              <th scope="col">Étape</th>
              <th scope="col">Ligne</th>
              {showScope && <th scope="col">Fonction</th>}
              {names.map((name) => (
                <th scope="col" key={name}>
                  <code>{name}</code>
                </th>
              ))}
              {showOutput && <th scope="col">Affichage</th>}
            </tr>
          </thead>
          <tbody>
            {steps.map((step, index) => (
              <tr key={index}>
                <th scope="row">{index + 1}</th>
                <td>
                  <button
                    type="button"
                    className={styles.traceLine}
                    onClick={() => onGoToLine(step.line)}
                    aria-label={`Ligne ${step.line} : y aller dans l’éditeur`}>
                    {step.line}
                  </button>
                </td>
                {showScope && <td className={styles.traceScope}>{step.scope ?? ''}</td>}
                {cells[index].map((cell, column) => (
                  <td
                    key={names[column]}
                    className={clsx(styles.traceValue, cell.changed ? styles.traceChanged : styles.traceSame)}>
                    {cell.value}
                  </td>
                ))}
                {showOutput && <td className={styles.traceOutput}>{formatOutput(step.output)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.traceLegend}>
        Valeurs après chaque instruction, <span className={styles.traceChanged}>en couleur</span> quand elles
        viennent de changer.
        {truncated && ` Seules les ${steps.length} premières étapes sont suivies.`}
      </p>
    </div>
  );
}
