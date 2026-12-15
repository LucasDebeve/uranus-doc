/**
 * Calendrier de l'année, par niveau. Affiché sur les pages « Progression de l'année »
 * (docs/snt/progression.mdx, docs/nsi/premiere/progression.mdx, docs/nsi/terminale/progression.mdx).
 *
 * ⚠️ Les dates ci-dessous sont un EXEMPLE de progression : à ajuster avant publication.
 *
 * Chaque ligne :
 *   - title : intitulé affiché
 *   - from  : date de début (AAAA-MM-JJ) ; pour une évaluation, c'est sa date
 *   - to    : date de fin (facultatif, même jour que `from` si absent)
 *   - kind  : 'chapitre' | 'projet' | 'evaluation' | 'vacances'
 *   - doc   : page de cours à lier (chemin dans docs/, sans extension), facultatif.
 *             Pour lier un dossier (sa page d'index), donner son chemin dans docs/.
 *   - note  : précision affichée sous le titre (facultatif)
 *
 * L'état « Vu / En cours / À venir » est calculé automatiquement à partir de la date du jour.
 * Les vacances découpent l'année en périodes : chaque ligne est rangée dans la période où elle commence.
 */

export type ProgressionKind = 'chapitre' | 'projet' | 'evaluation' | 'vacances';

export type ProgressionEntry = {
  title: string;
  from: string;
  to?: string;
  kind: ProgressionKind;
  doc?: string;
  note?: string;
};

export type ProgressionLevel = 'snt' | 'nsiPremiere' | 'nsiTerminale';

export type Progression = {
  label: string;
  schoolYear: string;
  entries: ProgressionEntry[];
};

/** Vacances de la zone de l'établissement : elles délimitent les périodes affichées. */
const VACANCES: ProgressionEntry[] = [
  {title: 'Vacances de la Toussaint', from: '2026-10-17', to: '2026-11-01', kind: 'vacances'},
  {title: 'Vacances de Noël', from: '2026-12-19', to: '2027-01-03', kind: 'vacances'},
  {title: 'Vacances d’hiver', from: '2027-02-20', to: '2027-03-07', kind: 'vacances'},
  {title: 'Vacances de printemps', from: '2027-04-17', to: '2027-05-02', kind: 'vacances'},
  {title: 'Vacances d’été', from: '2027-07-03', to: '2027-08-31', kind: 'vacances'},
];

export const PROGRESSIONS: Record<ProgressionLevel, Progression> = {
  snt: {
    label: 'SNT — Seconde',
    schoolYear: '2026-2027',
    entries: [
      {title: 'Présentation de la SNT', from: '2026-09-01', to: '2026-09-11', kind: 'chapitre', doc: 'snt/presentation'},
      {title: 'Internet', from: '2026-09-14', to: '2026-10-16', kind: 'chapitre'},
      {title: 'Évaluation : Internet', from: '2026-10-16', kind: 'evaluation'},
      {title: 'Le Web', from: '2026-11-02', to: '2026-12-11', kind: 'chapitre'},
      {title: 'Évaluation : Le Web', from: '2026-12-11', kind: 'evaluation'},
      {title: 'Les réseaux sociaux', from: '2026-12-14', to: '2027-01-29', kind: 'chapitre'},
      {title: 'Les données structurées', from: '2027-02-01', to: '2027-03-12', kind: 'chapitre'},
      {title: 'Évaluation : données structurées', from: '2027-03-12', kind: 'evaluation'},
      {title: 'Localisation, cartographie et mobilité', from: '2027-03-15', to: '2027-04-16', kind: 'chapitre'},
      {title: 'La photographie numérique', from: '2027-04-19', to: '2027-05-21', kind: 'chapitre'},
      {title: 'Informatique embarquée et objets connectés', from: '2027-05-24', to: '2027-06-18', kind: 'projet', note: 'Mini-projet en groupe'},
      ...VACANCES,
    ],
  },

  nsiPremiere: {
    label: 'Première NSI',
    schoolYear: '2026-2027',
    entries: [
      // Période 1 (1er sept. → 16 oct.)
      {title: 'Règles de classe', from: '2026-09-01', to: '2026-09-04', kind: 'chapitre', doc: 'nsi/premiere/regles-classe'},
      {title: 'Numération: entier en base b', from: '2026-09-07', to: '2026-10-02', kind: 'chapitre', doc: 'nsi/premiere/representation-donnees/entiers-naturels/objectifs'},
      {title: 'Python : variables, opérateurs et fonctions', from: '2026-09-07', to: '2026-10-02', kind: 'chapitre', doc: 'nsi/premiere/python/variables-op-fonctions'},
      {title: 'Python : conditions et boucles', from: '2026-10-05', to: '2026-10-09', kind: 'chapitre', doc: 'nsi/premiere/python/conditions-boucles'},
      {title: 'TP compétences : tracés mathématiques', from: '2026-10-09', kind: 'evaluation'},
      {title: 'Architecture materielle : montage de PC ?', from: '2026-10-12', to: '2026-10-16', kind: 'chapitre', doc: 'nsi/premiere/architecture/ordinateurs'},
      // fiche de révision sur la numération des entiers positifs 
        // ou sur les boucles et conditions

      // Période 2 (2 nov. → 18 déc.)
      {title: 'Les entiers relatifs', from: '2026-11-02', to: '2026-11-06', kind: 'chapitre'},
      {title: 'Séquences (tableaux, p-uplets), spécification et tests : PUZZLE', from: '2026-11-09', to: '2026-11-18', kind: 'chapitre'},
      {title: 'Système d’exploitation', from: '2026-11-18', to: '2026-11-27', kind: 'chapitre'}, 
      {title: 'TP compétences : embouteillage fantôme', from: '2026-11-27', kind: 'evaluation'},
      {title: 'Réseaux : adresses IP, masques, paquets, protocoles', from: '2026-12-01', to: '2026-12-11', kind: 'chapitre'},
      {title: 'TP compétences : LAN', from: '2026-12-11', kind: 'evaluation'},
      {title: 'Projet 1 : jeu en mode texte (tableaux, boucles, fonctions spécifiées)', from: '2026-12-14', to: '2026-12-18', kind: 'projet'},
      // joyeuses fêtes <3

      // Période 3  (4 janv. → 19 févr.)
      {title: 'Plan de travail : flottants, texte, tableaux en compréhension, bibliothèques', from: '2027-01-04', to: '2027-01-22', kind: 'chapitre'},
      {title: 'TP compétences : Ariane 5', from: '2027-01-22', kind: 'evaluation'},
      {title: 'Algorithmes 1/3 : Parcours séquentiels et recherche dichotomique', from: '2027-01-25', to: '2027-02-05', kind: 'chapitre'},   
      {title: 'TP compétences : embouteillage fantôme', from: '2027-02-05', kind: 'evaluation'},
      {title: 'Tris par sélection et par insertion', from: '2027-02-08', to: '2027-02-19', kind: 'chapitre'},
      // cartes mentales sur les tris sélection et insertion.

      // Période 4 (8 mars → 16 avr.)
      {title: 'Plan de travail : Dictionnaires, tables CSV, tri et fusion', from: '2027-03-08', to: '2027-03-26', kind: 'chapitre'},
      {title: 'TP compétences : données ouvertes', from: '2027-03-12', kind: 'evaluation'},
      {title: 'Projet 2 Algorithmes 2/3 : algorithmes gloutons', from: '2027-03-30', to: '2027-04-02', kind: 'projet'},
      {title: 'Web, partie guidée : HTML, CSS, événements, interaction, client-serveur', from: '2027-04-05', to: '2027-04-16', kind: 'chapitre'}, 
      // devoir de remobilisation de la période

      // Période 5
      {title: 'Projet 3, phase 1 : cahier des charges, maquette du site et formulaire (plan de travail Web : GET/POST, client-serveur, HTTPS)', from: '2027-05-03', to: '2027-05-14', kind: 'projet'},
      {title: 'Algorithmes 3/3 : k plus proches voisins, retour sur dichotomie et algos gloutons', from: '2027-05-18', to: '2027-05-21', kind: 'chapitre'},
      {title: 'Projet 3, phase 2 : intégration du kNN, tests, soutenance', from: '2027-05-24', to: '2027-06-25', kind: 'projet'},
      ...VACANCES,
    ],
  },

  nsiTerminale: {
    label: 'NSI — Terminale',
    schoolYear: '2026-2027',
    entries: [
      {title: 'Bases de données : introduction', from: '2026-09-01', to: '2026-09-25', kind: 'chapitre', doc: 'nsi/terminale/bdd/introduction'},
      {title: 'Le langage SQL', from: '2026-09-28', to: '2026-10-16', kind: 'chapitre', doc: 'nsi/terminale/bdd/sql_base'},
      {title: 'Évaluation : bases de données et SQL', from: '2026-10-16', kind: 'evaluation'},
      {title: 'Récursivité', from: '2026-11-02', to: '2026-11-27', kind: 'chapitre'},
      {title: 'Évaluation : récursivité', from: '2026-11-27', kind: 'evaluation'},
      {title: 'Programmation orientée objet', from: '2026-11-30', to: '2026-12-18', kind: 'chapitre'},
      {title: 'Listes, piles et files', from: '2027-01-04', to: '2027-01-29', kind: 'chapitre'},
      {title: 'Arbres', from: '2027-02-01', to: '2027-03-05', kind: 'chapitre'},
      {title: 'Bac blanc', from: '2027-03-10', kind: 'evaluation'},
      {title: 'Graphes', from: '2027-03-08', to: '2027-04-09', kind: 'chapitre'},
      {title: 'Révisions et épreuve pratique', from: '2027-04-12', to: '2027-05-28', kind: 'projet'},
      ...VACANCES,
    ],
  },
};
