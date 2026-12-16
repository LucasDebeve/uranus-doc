import React, {useId, useMemo, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {trainerStyles as s} from '@site/src/components/Entraineurs/core/Entraineur';
import {
  classerArbre,
  diviser,
  effectifsNoeuds,
  elaguer,
  feuilleDe,
  feuilles,
  predictionNoeud,
  RACINE,
  regionNoeud,
  seuilPropose,
  type Arbre,
  type EffectifsNoeud,
  type Exemple,
} from '../commun/classification';
import {jeuDeDonnees, type JeuDeDonnees, type JeuId} from '../commun/donnees';
import Curseur, {NOMBRE} from '../commun/Curseur';
import NuagePoints, {TableauExemples} from '../commun/NuagePoints';
import Resultats, {ChoixEnsemble, ChoixGroupe, exemplesDe, type Ensemble} from '../commun/Evaluation';
import styles from '../commun/ia.module.css';

export type ArbreDecisionProps = {
  /**
   * Jeu de données : `'animaux'` (chat ou chien), `'fruits'` (pomme mûre), `'messages'`
   * (message indésirable), ou un jeu fourni par l'enseignant. Par défaut : `'animaux'`.
   */
  donnees?: JeuId | JeuDeDonnees;
  /** Résultats par groupe, pour étudier les biais (jeux `fruits` et `messages`). Par défaut : false. */
  groupes?: boolean;
  /**
   * Nombre maximal de questions successives. `1` : une seule question, c'est une règle écrite
   * (« si … alors … sinon … »). Par défaut : 3.
   */
  profondeurMax?: number;
};

type Contexte = {
  jeu: JeuDeDonnees;
  arbre: Arbre;
  setArbre: (modifier: (arbre: Arbre) => Arbre) => void;
  effectifs: ReadonlyMap<string, EffectifsNoeud>;
  entrainement: readonly Exemple[];
  profondeurMax: number;
};

/** Effectifs d'entraînement d'un nœud, en texte et en barre. */
function Effectifs({jeu, effectifs}: {jeu: JeuDeDonnees; effectifs: EffectifsNoeud}): ReactNode {
  const {positifs, negatifs} = effectifs;
  const n = positifs + negatifs;
  return (
    <div className={styles.effectifs}>
      <span>
        {n === 0 ? (
          'aucun exemple d’entraînement'
        ) : (
          <>
            {n} exemple{n > 1 ? 's' : ''} : <span className={styles.textePositif}>{positifs} {jeu.classes.positif}</span>,{' '}
            <span className={styles.texteNegatif}>{negatifs} {jeu.classes.negatif}</span>
          </>
        )}
      </span>
      {n > 0 && (
        <span className={styles.repartition} aria-hidden="true">
          <span className={styles.repartitionPositif} style={{flexGrow: positifs}} />
          <span className={styles.repartitionNegatif} style={{flexGrow: negatifs}} />
        </span>
      )}
    </div>
  );
}

/** Un nœud de l'arbre : une question (et ses deux branches) ou une feuille (une prédiction). */
function Noeud({chemin, contexte}: {chemin: string; contexte: Contexte}): ReactNode {
  const {jeu, arbre, setArbre, effectifs, entrainement, profondeurMax} = contexte;
  const caracteristiqueId = useId();
  const division = arbre[chemin];
  const e = effectifs.get(chemin) ?? {positifs: 0, negatifs: 0};

  if (!division) {
    const prediction = predictionNoeud(chemin, effectifs);
    const egalite = e.positifs === e.negatifs;
    const peutDiviser = chemin.length < profondeurMax;
    const ajouterQuestion = () => {
      const ici = entrainement.filter((exemple) => feuilleDe(arbre, exemple.valeurs) === chemin);
      const c = jeu.caracteristiques[0];
      setArbre((a) => diviser(a, chemin, {caracteristique: 0, seuil: seuilPropose(ici, 0, c)}));
    };
    return (
      <div className={clsx(styles.noeud, styles.feuille)}>
        <Effectifs jeu={jeu} effectifs={e} />
        <p className={styles.prediction}>
          Prédiction :{' '}
          <span className={prediction ? styles.badgePositif : styles.badgeNegatif}>
            {prediction ? jeu.classes.positif : jeu.classes.negatif}
          </span>
          {egalite && chemin !== RACINE && <span className={styles.aide}> (égalité : comme la question au-dessus)</span>}
        </p>
        {peutDiviser && (
          <button type="button" className={styles.petitBouton} onClick={ajouterQuestion}>
            + Poser une question ici
          </button>
        )}
      </div>
    );
  }

  const c = jeu.caracteristiques[division.caracteristique];
  const unite = c.unite ? ` ${c.unite}` : '';
  const condition = `${c.nom} < ${NOMBRE.format(division.seuil)}${unite}`;
  const changerCaracteristique = (index: 0 | 1) => {
    const ici = entrainement.filter((exemple) => feuilleDe(elaguer(arbre, chemin), exemple.valeurs) === chemin);
    setArbre((a) => diviser(a, chemin, {caracteristique: index, seuil: seuilPropose(ici, index, jeu.caracteristiques[index])}));
  };

  return (
    <div className={styles.noeud}>
      <Effectifs jeu={jeu} effectifs={e} />
      <div className={styles.question}>
        <div className={styles.questionChamp}>
          <label htmlFor={caracteristiqueId} className={styles.curseurLabel}>
            Question
          </label>
          <select
            id={caracteristiqueId}
            className={styles.champ}
            value={division.caracteristique}
            onChange={(ev) => changerCaracteristique(Number(ev.target.value) as 0 | 1)}>
            {jeu.caracteristiques.map((caracteristique, index) => (
              <option key={caracteristique.nom} value={index}>
                {caracteristique.nom} &lt; seuil ?
              </option>
            ))}
          </select>
        </div>
        <Curseur
          label="Seuil"
          valeur={division.seuil}
          plage={c}
          unite={c.unite}
          onChange={(seuil) => setArbre((a) => diviser(a, chemin, {...division, seuil}))}
        />
        <button type="button" className={styles.petitBouton} onClick={() => setArbre((a) => elaguer(a, chemin))}>
          Retirer la question
        </button>
      </div>
      <ul className={styles.branches}>
        <li>
          <span className={styles.branche}>
            <span className={styles.brancheReponse}>Oui</span> {condition}
          </span>
          <Noeud chemin={`${chemin}o`} contexte={contexte} />
        </li>
        <li>
          <span className={styles.branche}>
            <span className={styles.brancheReponse}>Non</span> {c.nom} ≥ {NOMBRE.format(division.seuil)}
            {unite}
          </span>
          <Noeud chemin={`${chemin}n`} contexte={contexte} />
        </li>
      </ul>
    </div>
  );
}

/**
 * Arbre de décision construit par l'élève : chaque question compare une caractéristique à un seuil,
 * et chaque feuille prédit la classe la plus fréquente parmi ses exemples d'entraînement.
 *
 * Usage minimal dans un .mdx : <ArbreDecision />
 */
export default function ArbreDecision({donnees = 'animaux', groupes = false, profondeurMax = 3}: ArbreDecisionProps): ReactNode {
  const jeu = jeuDeDonnees(donnees);
  const [arbre, setArbreBrut] = useState<Arbre>({});
  const [ensemble, setEnsemble] = useState<Ensemble>('entrainement');
  const [groupe, setGroupe] = useState<string | null>(null);
  const titreId = useId();

  const entrainement = useMemo(() => exemplesDe(jeu, 'entrainement'), [jeu]);
  const effectifs = useMemo(() => effectifsNoeuds(arbre, entrainement), [arbre, entrainement]);
  const classer = useMemo(() => classerArbre(arbre, entrainement), [arbre, entrainement]);
  const affiches = exemplesDe(jeu, ensemble);
  const nbQuestions = Object.keys(arbre).length;
  const regle = profondeurMax === 1;

  const contexte: Contexte = {
    jeu,
    arbre,
    setArbre: (modifier) => setArbreBrut(modifier),
    effectifs,
    entrainement,
    profondeurMax,
  };

  return (
    <section className={clsx(s.trainer, styles.outil)} aria-labelledby={titreId} data-pdf="masquer">
      <header className={s.header}>
        <p className={s.kicker}>IA prédictive</p>
        <h3 className={s.title} id={titreId}>
          {regle ? 'Règle de classement' : 'Arbre de décision'} : {jeu.titre}
        </h3>
      </header>

      <div className={styles.contenu}>
        <p className={styles.intro}>
          {jeu.description}{' '}
          {regle
            ? 'Écrivez une règle : une question sur une caractéristique, comparée à un seuil.'
            : 'Construisez un arbre : chaque question compare une caractéristique à un seuil, et envoie l’exemple vers « oui » ou « non ».'}{' '}
          Chaque feuille prédit la classe la plus fréquente parmi ses exemples d’entraînement. Les caractéristiques testées et
          les seuils sont les <strong>paramètres</strong> de {regle ? 'la règle' : 'l’arbre'}.
        </p>

        <div className={styles.arbre} role="group" aria-label={regle ? 'Règle' : 'Arbre de décision'}>
          <Noeud chemin={RACINE} contexte={contexte} />
        </div>
        <div className={styles.bilan}>
          <p className={styles.compteur}>
            {nbQuestions === 0
              ? 'Aucune question : tous les exemples reçoivent la même prédiction.'
              : `${nbQuestions} question${nbQuestions > 1 ? 's' : ''}, ${feuilles(arbre).length} feuilles.`}
          </p>
          <button type="button" className={s.secondary} onClick={() => setArbreBrut({})} disabled={nbQuestions === 0}>
            Tout effacer
          </button>
        </div>

        <div className={styles.affichage}>
          <ChoixEnsemble jeu={jeu} valeur={ensemble} onChange={setEnsemble} />
          {groupes && <ChoixGroupe jeu={jeu} valeur={groupe} onChange={setGroupe} />}
        </div>

        <NuagePoints
          jeu={jeu}
          exemples={affiches}
          classer={classer}
          groupe={groupe}
          description={`Nuage des ${affiches.length} exemples, ${jeu.caracteristiques[0].nom} en abscisse et ${jeu.caracteristiques[1].nom} en ordonnée, découpé en rectangles par les questions de l’arbre. Le détail est dans le tableau des exemples.`}
          fond={(echelle) => (
            <>
              {feuilles(arbre).map((feuille) => {
                const [[x0, x1], [y0, y1]] = regionNoeud(arbre, feuille, echelle.bornes);
                return (
                  <rect
                    key={feuille}
                    x={echelle.x(x0)}
                    y={echelle.y(y1)}
                    width={Math.max(0, echelle.x(x1) - echelle.x(x0))}
                    height={Math.max(0, echelle.y(y0) - echelle.y(y1))}
                    className={predictionNoeud(feuille, effectifs) ? styles.zonePositif : styles.zoneNegatif}
                  />
                );
              })}
              {Object.keys(arbre).map((chemin) => {
                const division = arbre[chemin];
                const [[x0, x1], [y0, y1]] = regionNoeud(arbre, chemin, echelle.bornes);
                const vertical = division.caracteristique === 0;
                return (
                  <line
                    key={`q${chemin}`}
                    x1={echelle.x(vertical ? division.seuil : x0)}
                    x2={echelle.x(vertical ? division.seuil : x1)}
                    y1={echelle.y(vertical ? y0 : division.seuil)}
                    y2={echelle.y(vertical ? y1 : division.seuil)}
                    className={styles.frontiere}
                  />
                );
              })}
            </>
          )}
        />
        <TableauExemples jeu={jeu} exemples={affiches} classer={classer} />

        <Resultats jeu={jeu} ensemble={ensemble} classer={classer} parGroupe={groupes} />
      </div>
    </section>
  );
}
