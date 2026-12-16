import React, {type CSSProperties, type ReactNode} from 'react';
import clsx from 'clsx';
import type {Successor} from './modele';
import styles from './styles.module.css';

/** Dernier tirage effectué : de quel mot on partait, les mots possibles et le mot choisi. */
export type DrawInfo = {
  /** Numéro du tirage : relance l'animation de l'aiguille à chaque nouveau tirage. */
  id: number;
  from: string;
  successors: readonly Successor[];
  /** Nombre tiré au hasard, entre 0 et 1 (null : aucun mot ne suit, pas de tirage). */
  random: number | null;
  chosen: string | null;
};

const PERCENT = new Intl.NumberFormat('fr-FR', {style: 'percent', maximumFractionDigits: 0});
/** Nombre tiré, tronqué (et non arrondi) : il reste dans la zone où l'aiguille est tombée. */
const DECIMAL = new Intl.NumberFormat('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

/** Nombre de couleurs de la palette des zones (styles.module.css). */
const COLORS = 6;

/** Un mot ou un jeton cité dans une phrase : « mot ». */
export function Word({mot}: {mot: string}): ReactNode {
  return <span className={styles.word}>«&nbsp;{mot}&nbsp;»</span>;
}

/**
 * Explique un tirage : la barre de 0 à 100 % est partagée entre les mots possibles, en zones
 * proportionnelles à leur fréquence ; le nombre tiré au hasard tombe dans l'une d'elles.
 */
export default function Tirage({draw}: {draw: DrawInfo}): ReactNode {
  const {from, successors, random, chosen} = draw;

  if (successors.length === 0) {
    return (
      <div className={styles.draw}>
        <p className={styles.drawText}>
          <Word mot={from} /> est le dernier mot du corpus : aucun mot ne le suit jamais. Le modèle ne peut pas continuer.
        </p>
      </div>
    );
  }

  const total = successors[0].total;
  const single = successors.length === 1;

  return (
    <div className={styles.draw}>
      <p className={styles.drawText}>
        Dans le corpus, <Word mot={from} /> est suivi {total === 1 ? 'une seule fois' : `${total} fois`}{' '}
        {single ? 'et toujours par le même mot.' : `par ${successors.length} mots différents.`}
      </p>

      {/* La barre illustre la liste qui suit : inutile de la lire une seconde fois. */}
      <div className={styles.bar} aria-hidden="true">
        {successors.map((successor, index) => (
          <span
            key={successor.word}
            className={clsx(styles.zone, chosen !== null && successor.word !== chosen && styles.zoneOther)}
            style={{flexGrow: successor.count, '--zone-color': `var(--bigramme-color-${index % COLORS})`} as CSSProperties}>
            <span className={styles.zoneLabel}>{successor.word}</span>
          </span>
        ))}
        {random !== null && !single && (
          <span key={draw.id} className={styles.needle} style={{left: `${random * 100}%`}} />
        )}
      </div>

      <ul className={styles.legend}>
        {successors.map((successor, index) => (
          <li key={successor.word} className={clsx(successor.word === chosen && styles.legendChosen)}>
            <span
              className={styles.swatch}
              style={{'--zone-color': `var(--bigramme-color-${index % COLORS})`} as CSSProperties}
              aria-hidden="true"
            />
            <Word mot={successor.word} />
            <span className={styles.legendFreq}>
              {successor.count} fois sur {successor.total}, soit {PERCENT.format(successor.count / successor.total)}
            </span>
            {successor.word === chosen && <span className={styles.chosenTag}>choisi</span>}
          </li>
        ))}
      </ul>

      {chosen !== null && random !== null && (
        <p className={styles.drawText}>
          {single ? (
            <>
              Pas de hasard ici : le mot suivant est forcément <Word mot={chosen} />.
            </>
          ) : (
            <>
              Nombre tiré au hasard entre 0 et 1 : <strong>{DECIMAL.format(Math.floor(random * 100) / 100)}</strong>. Il tombe dans la zone de{' '}
              <Word mot={chosen} />.
            </>
          )}
        </p>
      )}
    </div>
  );
}
