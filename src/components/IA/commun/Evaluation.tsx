import React, {useId, type ReactNode} from 'react';
import clsx from 'clsx';
import {compter, groupes as groupesDe, tauxReussite, type Classifieur, type Exemple} from './classification';
import type {JeuDeDonnees} from './donnees';
import TableauErreurs, {POURCENT} from './TableauErreurs';
import styles from './ia.module.css';

export type Ensemble = 'entrainement' | 'test';

export function exemplesDe(jeu: JeuDeDonnees, ensemble: Ensemble): Exemple[] {
  return jeu.exemples.filter((e) => e.test === (ensemble === 'test'));
}

/** Choix des exemples affichés : ceux de l'apprentissage, ou les exemples nouveaux (test). */
export function ChoixEnsemble({
  jeu,
  valeur,
  onChange,
}: {
  jeu: JeuDeDonnees;
  valeur: Ensemble;
  onChange: (ensemble: Ensemble) => void;
}): ReactNode {
  const nom = useId();
  const options: {ensemble: Ensemble; titre: string; aide: string}[] = [
    {ensemble: 'entrainement', titre: 'Données d’entraînement', aide: 'pour régler le classifieur'},
    {ensemble: 'test', titre: 'Données de test', aide: 'exemples nouveaux'},
  ];
  return (
    <fieldset className={styles.segments}>
      <legend className={styles.visuallyHidden}>Exemples affichés</legend>
      {options.map(({ensemble, titre, aide}) => (
        <label key={ensemble} className={styles.segment}>
          <input type="radio" name={nom} checked={valeur === ensemble} onChange={() => onChange(ensemble)} />
          <span className={styles.segmentTitre}>
            {titre} ({exemplesDe(jeu, ensemble).length})
          </span>
          <span className={styles.segmentAide}>{aide}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Choix d'un groupe à mettre en évidence dans le nuage de points. */
export function ChoixGroupe({
  jeu,
  valeur,
  onChange,
}: {
  jeu: JeuDeDonnees;
  valeur: string | null;
  onChange: (groupe: string | null) => void;
}): ReactNode {
  const id = useId();
  return (
    <div className={styles.choixGroupe}>
      <label htmlFor={id}>Mettre en évidence</label>
      <select id={id} className={styles.champ} value={valeur ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">tous les exemples</option>
        {groupesDe(jeu.exemples).map((groupe) => (
          <option key={groupe} value={groupe}>
            {groupe}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Résultats du classifieur sur les exemples choisis : tableau croisé des erreurs, et, avec
 * `parGroupe`, le taux de réussite et le tableau de chaque groupe.
 */
export default function Resultats({
  jeu,
  ensemble,
  classer,
  parGroupe,
}: {
  jeu: JeuDeDonnees;
  ensemble: Ensemble;
  classer: Classifieur;
  parGroupe: boolean;
}): ReactNode {
  const exemples = exemplesDe(jeu, ensemble);
  const entrainement = exemplesDe(jeu, 'entrainement');
  const nomEnsemble = ensemble === 'test' ? 'données de test' : 'données d’entraînement';
  const liste = parGroupe ? groupesDe(jeu.exemples) : [];

  return (
    <div className={styles.resultats}>
      <TableauErreurs
        comptage={compter(exemples, classer)}
        classes={jeu.classes}
        titre={`Tableau croisé des erreurs (${nomEnsemble})`}
      />

      {liste.length > 0 && (
        <section className={styles.groupes} aria-label="Résultats par groupe">
          <h5 className={styles.sousTitre}>Par groupe ({nomEnsemble})</h5>
          <ul className={styles.barresGroupes}>
            {liste.map((groupe) => {
              const taux = tauxReussite(compter(exemples.filter((e) => e.groupe === groupe), classer));
              const presents = entrainement.filter((e) => e.groupe === groupe).length;
              return (
                <li key={groupe}>
                  <span className={styles.groupeNom}>{groupe}</span>
                  <span className={styles.jauge} aria-hidden="true">
                    <span
                      className={clsx(styles.jaugeValeur, taux !== null && taux < 0.75 && styles.jaugeFaible)}
                      style={{width: `${(taux ?? 0) * 100}%`}}
                    />
                  </span>
                  <span className={styles.groupeTaux}>
                    {taux === null ? '—' : POURCENT.format(taux)}
                    <span className={styles.visuallyHidden}> de réussite</span>
                  </span>
                  <span className={styles.groupePresence}>
                    {presents} exemple{presents > 1 ? 's' : ''} sur {entrainement.length} à l’entraînement
                  </span>
                </li>
              );
            })}
          </ul>
          <div className={styles.grilleGroupes}>
            {liste.map((groupe) => (
              <TableauErreurs
                key={groupe}
                compact
                titre={groupe}
                comptage={compter(exemples.filter((e) => e.groupe === groupe), classer)}
                classes={jeu.classes}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
