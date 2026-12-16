import React, {useId, type ReactNode} from 'react';
import type {Plage} from './classification';
import styles from './ia.module.css';

export const NOMBRE = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2});

type Props = {
  label: ReactNode;
  valeur: number;
  plage: Plage;
  onChange: (valeur: number) => void;
  /** Unité affichée après la valeur. */
  unite?: string;
  /** Élément qui décrit l'effet du réglage (lu à la prise du focus). */
  describedBy?: string;
};

/** Curseur avec sa valeur affichée ; réglable au clavier (flèches, Page précédente/suivante). */
export default function Curseur({label, valeur, plage, onChange, unite, describedBy}: Props): ReactNode {
  const id = useId();
  const texte = `${NOMBRE.format(valeur)}${unite ? ` ${unite}` : ''}`;
  return (
    <div className={styles.curseur}>
      <label htmlFor={id} className={styles.curseurLabel}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        className={styles.curseurInput}
        min={plage.min}
        max={plage.max}
        step={plage.pas}
        value={valeur}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={texte}
        aria-describedby={describedBy}
      />
      <output htmlFor={id} className={styles.curseurValeur}>
        {texte}
      </output>
    </div>
  );
}
