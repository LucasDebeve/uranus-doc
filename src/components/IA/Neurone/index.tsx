import React, {useId, useMemo, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {trainerStyles as s} from '@site/src/components/Entraineurs/core/Entraineur';
import {
  ajusterNeurone,
  classerNeurone,
  compter,
  erreurs,
  frontiereNeurone,
  sommePonderee,
  zoneNeurone,
  type Neurone as Parametres,
} from '../commun/classification';
import {createRandom} from '../commun/hasard';
import {jeuDeDonnees, type JeuDeDonnees, type JeuId} from '../commun/donnees';
import Curseur, {NOMBRE} from '../commun/Curseur';
import NuagePoints, {TableauExemples} from '../commun/NuagePoints';
import Resultats, {ChoixEnsemble, ChoixGroupe, exemplesDe, type Ensemble} from '../commun/Evaluation';
import styles from '../commun/ia.module.css';

export type NeuroneProps = {
  /**
   * Jeu de données : `'animaux'` (chat ou chien), `'fruits'` (pomme mûre), `'messages'`
   * (message indésirable), ou un jeu fourni par l'enseignant. Par défaut : `'animaux'`.
   */
  donnees?: JeuId | JeuDeDonnees;
  /** Résultats par groupe, pour étudier les biais (jeux `fruits` et `messages`). Par défaut : false. */
  groupes?: boolean;
  /**
   * Bouton « Ajuster automatiquement » : l'outil cherche lui-même les poids et le seuil (l'entraînement
   * d'un neurone est hors programme, mais un outil qui l'effectue peut être utilisé). Par défaut : false.
   */
  ajustementAuto?: boolean;
  /** Poids et seuil de départ. Par défaut : ceux du jeu de données (volontairement mal réglés). */
  depart?: Parametres;
};

/** « + 0,5 × Masse », « − 0,2 × Taille » : un terme de la somme pondérée. */
function terme(poids: number, nom: string, premier: boolean): string {
  const signe = poids < 0 ? '− ' : premier ? '' : '+ ';
  return `${signe}${NOMBRE.format(Math.abs(poids))} × ${nom}`;
}

/**
 * Neurone artificiel à deux entrées : somme pondérée des caractéristiques, comparée à un seuil.
 * L'élève règle les poids et le seuil pour réduire les erreurs, puis teste sur des exemples nouveaux.
 *
 * Usage minimal dans un .mdx : <Neurone />
 */
export default function Neurone({donnees = 'animaux', groupes = false, ajustementAuto = false, depart}: NeuroneProps): ReactNode {
  const jeu = jeuDeDonnees(donnees);
  const initial = depart ?? jeu.neurone.depart;
  const [neurone, setNeurone] = useState<Parametres>(initial);
  const [ensemble, setEnsemble] = useState<Ensemble>('entrainement');
  const [groupe, setGroupe] = useState<string | null>(null);
  const [essai, setEssai] = useState<[number, number]>(() => [...exemplesDe(jeu, 'test')[0].valeurs]);
  const [ajustements, setAjustements] = useState(0);

  const titreId = useId();
  const erreursId = useId();
  const essaiIds = [useId(), useId()];

  const [c1, c2] = jeu.caracteristiques;
  const {plages} = jeu.neurone;
  const classer = useMemo(() => classerNeurone(neurone), [neurone]);
  const entrainement = exemplesDe(jeu, 'entrainement');
  const nbErreurs = erreurs(compter(entrainement, classer));
  const affiches = exemplesDe(jeu, ensemble);
  const modifie = neurone.poids[0] !== initial.poids[0] || neurone.poids[1] !== initial.poids[1] || neurone.seuil !== initial.seuil;

  const regler = (changement: Partial<{w1: number; w2: number; seuil: number}>) =>
    setNeurone((n) => ({
      poids: [changement.w1 ?? n.poids[0], changement.w2 ?? n.poids[1]],
      seuil: changement.seuil ?? n.seuil,
    }));

  const ajuster = () => {
    setNeurone((n) => ajusterNeurone(n, entrainement, plages, createRandom(ajustements + 1)));
    setAjustements((a) => a + 1);
  };

  const somme = sommePonderee(neurone, essai);
  const positif = somme >= neurone.seuil;

  return (
    <section className={clsx(s.trainer, styles.outil)} aria-labelledby={titreId} data-pdf="masquer">
      <header className={s.header}>
        <p className={s.kicker}>IA prédictive</p>
        <h3 className={s.title} id={titreId}>
          Neurone artificiel : {jeu.titre}
        </h3>
      </header>

      <div className={styles.contenu}>
        <p className={styles.intro}>
          {jeu.description} Le neurone multiplie chaque caractéristique par un <strong>poids</strong>, additionne les
          résultats, puis compare cette somme à un <strong>seuil</strong>. Les poids et le seuil sont ses{' '}
          <strong>paramètres</strong> : réglez-les pour faire le moins d’erreurs possible.
        </p>

        <div className={styles.formule} role="group" aria-label="Calcul du neurone">
          <p>
            <span className={styles.formuleMot}>somme</span> = {terme(neurone.poids[0], c1.nom, true)}{' '}
            {terme(neurone.poids[1], c2.nom, false)}
          </p>
          <p>
            si <span className={styles.formuleMot}>somme</span> ≥ {NOMBRE.format(neurone.seuil)} :{' '}
            <span className={styles.badgePositif}>{jeu.classes.positif}</span> ; sinon :{' '}
            <span className={styles.badgeNegatif}>{jeu.classes.negatif}</span>
          </p>
        </div>

        <div className={styles.curseurs}>
          <Curseur
            label={<>Poids de « {c1.nom} »</>}
            valeur={neurone.poids[0]}
            plage={plages.poids}
            onChange={(w1) => regler({w1})}
            describedBy={erreursId}
          />
          <Curseur
            label={<>Poids de « {c2.nom} »</>}
            valeur={neurone.poids[1]}
            plage={plages.poids}
            onChange={(w2) => regler({w2})}
            describedBy={erreursId}
          />
          <Curseur
            label="Seuil"
            valeur={neurone.seuil}
            plage={plages.seuil}
            onChange={(seuil) => regler({seuil})}
            describedBy={erreursId}
          />
        </div>

        <div className={styles.bilan}>
          <p id={erreursId} className={clsx(styles.compteur, nbErreurs === 0 && styles.compteurParfait)}>
            <strong>{nbErreurs}</strong> erreur{nbErreurs > 1 ? 's' : ''} sur les {entrainement.length} exemples
            d’entraînement
          </p>
          <div className={styles.boutons}>
            {ajustementAuto && (
              <button type="button" className={s.primary} onClick={ajuster} disabled={nbErreurs === 0}>
                Ajuster automatiquement
              </button>
            )}
            <button type="button" className={s.secondary} onClick={() => setNeurone(initial)} disabled={!modifie}>
              Revenir au départ
            </button>
          </div>
        </div>
        {ajustementAuto && ajustements > 0 && (
          <p className={styles.aide}>
            L’ordinateur a essayé des milliers de petites modifications des poids et du seuil, et gardé celles qui réduisaient
            les erreurs sur les données d’entraînement.
          </p>
        )}

        <div className={styles.affichage}>
          <ChoixEnsemble jeu={jeu} valeur={ensemble} onChange={setEnsemble} />
          {groupes && <ChoixGroupe jeu={jeu} valeur={groupe} onChange={setGroupe} />}
        </div>

        <NuagePoints
          jeu={jeu}
          exemples={affiches}
          classer={classer}
          groupe={groupe}
          description={`Nuage des ${affiches.length} exemples, ${c1.nom} en abscisse et ${c2.nom} en ordonnée. La droite où la somme vaut le seuil sépare la zone prédite ${jeu.classes.positif} de la zone prédite ${jeu.classes.negatif}. Le détail est dans le tableau des exemples.`}
          fond={(echelle) => {
            const frontiere = frontiereNeurone(neurone, echelle.bornes);
            return (
              <>
                <polygon points={echelle.polygone(zoneNeurone(neurone, echelle.bornes, true))} className={styles.zonePositif} />
                <polygon points={echelle.polygone(zoneNeurone(neurone, echelle.bornes, false))} className={styles.zoneNegatif} />
                {frontiere && (
                  <line
                    x1={echelle.x(frontiere[0][0])}
                    y1={echelle.y(frontiere[0][1])}
                    x2={echelle.x(frontiere[1][0])}
                    y2={echelle.y(frontiere[1][1])}
                    className={styles.frontiere}
                  />
                )}
              </>
            );
          }}
        />
        <TableauExemples jeu={jeu} exemples={affiches} classer={classer} />

        <section className={styles.calcul} aria-labelledby={`${titreId}-calcul`}>
          <h4 className={styles.sousTitre} id={`${titreId}-calcul`}>
            Le calcul pour un exemple
          </h4>
          <div className={styles.essai}>
            {jeu.caracteristiques.map((c, i) => (
              <div key={c.nom} className={styles.essaiChamp}>
                <label htmlFor={essaiIds[i]}>
                  {c.nom}
                  {c.unite ? ` (${c.unite})` : ''}
                </label>
                <input
                  id={essaiIds[i]}
                  type="number"
                  className={styles.champ}
                  min={c.min}
                  max={c.max}
                  step={c.pas}
                  value={essai[i]}
                  onChange={(e) => {
                    const valeur = Number(e.target.value);
                    setEssai((v) => (i === 0 ? [valeur, v[1]] : [v[0], valeur]));
                  }}
                />
              </div>
            ))}
          </div>
          <p className={styles.calculDetail}>
            somme = {NOMBRE.format(neurone.poids[0])} × {NOMBRE.format(essai[0])} + {NOMBRE.format(neurone.poids[1])} ×{' '}
            {NOMBRE.format(essai[1])} = <strong>{NOMBRE.format(somme)}</strong>
            <br />
            {NOMBRE.format(somme)} {positif ? '≥' : '<'} {NOMBRE.format(neurone.seuil)} : le neurone répond{' '}
            <span className={positif ? styles.badgePositif : styles.badgeNegatif}>
              {positif ? jeu.classes.positif : jeu.classes.negatif}
            </span>
          </p>
        </section>

        <Resultats jeu={jeu} ensemble={ensemble} classer={classer} parGroupe={groupes} />
      </div>
    </section>
  );
}
