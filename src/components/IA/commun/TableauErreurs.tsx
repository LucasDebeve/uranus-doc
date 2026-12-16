import React, {useId, type ReactNode} from 'react';
import clsx from 'clsx';
import {frequencesParLigne, tauxReussite, total, type Comptage} from './classification';
import styles from './ia.module.css';

export type TableauErreursProps = {
  /** Effectifs : vrais positifs, faux négatifs, faux positifs, vrais négatifs. */
  comptage: Comptage;
  /** Noms des deux classes ; la classe positive est celle que le système doit repérer. */
  classes: {positif: string; negatif: string};
  /** Titre au-dessus du tableau. Par défaut : « Tableau croisé des erreurs ». */
  titre?: string;
  /** Version réduite (tableaux par groupe). */
  compact?: boolean;
};

export const POURCENT = new Intl.NumberFormat('fr-FR', {style: 'percent', maximumFractionDigits: 0});

type Case = {cle: keyof Comptage; erreur: string | null};

/**
 * Tableau croisé des erreurs (matrice de confusion) à deux classes : la réalité en lignes,
 * la prédiction en colonnes. Chaque case donne l'effectif et sa part dans la ligne.
 */
export default function TableauErreurs({comptage, classes, titre = 'Tableau croisé des erreurs', compact = false}: TableauErreursProps): ReactNode {
  const titreId = useId();
  const frequences = frequencesParLigne(comptage);
  const n = total(comptage);
  const taux = tauxReussite(comptage);
  const lignes: {reel: string; cases: [Case, Case]}[] = [
    {reel: classes.positif, cases: [{cle: 'vraisPositifs', erreur: null}, {cle: 'fauxNegatifs', erreur: 'faux négatifs'}]},
    {reel: classes.negatif, cases: [{cle: 'fauxPositifs', erreur: 'faux positifs'}, {cle: 'vraisNegatifs', erreur: null}]},
  ];

  return (
    <figure className={clsx(styles.tableau, compact && styles.tableauCompact)} aria-labelledby={titreId}>
      <figcaption id={titreId} className={styles.tableauTitre}>
        {titre}
      </figcaption>
      <div className={styles.tableauScroll}>
        <table className={styles.matrice}>
          <thead>
            <tr>
              <td className={styles.coin}>
                <span>Réalité ↓</span>
                <span>Prédiction →</span>
              </td>
              <th scope="col">Prédit {classes.positif}</th>
              <th scope="col">Prédit {classes.negatif}</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map(({reel, cases}) => (
              <tr key={reel}>
                <th scope="row">Réellement {reel}</th>
                {cases.map(({cle, erreur}) => {
                  const frequence = frequences[cle];
                  return (
                    <td key={cle} className={clsx(styles.case, erreur ? styles.caseErreur : styles.caseJuste)}>
                      <span className={styles.effectif}>{comptage[cle]}</span>
                      {frequence !== null && <span className={styles.frequence}>{POURCENT.format(frequence)}</span>}
                      <span className={styles.nature}>{erreur ?? 'bien classés'}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!compact && (
        <p className={styles.aide}>
          Les pourcentages se lisent par ligne : parmi les exemples réellement {classes.positif}, la part prédite{' '}
          {classes.positif} et la part prédite {classes.negatif} (de même pour la ligne {classes.negatif}).
        </p>
      )}
      <p className={styles.reussite}>
        {taux === null ? (
          'Aucun exemple.'
        ) : (
          <>
            Taux de réussite : <strong>{POURCENT.format(taux)}</strong> ({comptage.vraisPositifs + comptage.vraisNegatifs} bien
            classés sur {n})
          </>
        )}
      </p>
    </figure>
  );
}
