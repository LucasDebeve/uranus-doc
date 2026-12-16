/**
 * Jeux de données des outils d'IA : deux caractéristiques, deux classes, des exemples
 * d'entraînement et de test. Les valeurs sont inventées (tirées au hasard avec une graine fixe :
 * identiques à chaque chargement), avec des groupes peu représentés pour étudier les biais.
 */
import {createRandom, normal} from './hasard.ts';
import type {Exemple, Neurone, Plage, PlagesNeurone} from './classification.ts';

export type Caracteristique = {
  nom: string;
  unite?: string;
  /** Bornes et précision des valeurs (et des seuils qu'on peut choisir). */
  min: number;
  max: number;
  pas: number;
};

export type JeuDeDonnees = {
  titre: string;
  /** Ce que le classifieur doit faire, en une phrase. */
  description: string;
  caracteristiques: readonly [Caracteristique, Caracteristique];
  /** Noms des deux classes ; la classe « positive » est celle que le système doit repérer. */
  classes: {positif: string; negatif: string};
  exemples: readonly Exemple[];
  /** Réglages des curseurs du neurone et paramètres de départ. */
  neurone: {plages: PlagesNeurone; depart: Neurone};
};

/** Exemples d'une même classe (et d'un même groupe), tirés autour de valeurs moyennes. */
type Paquet = {
  positif: boolean;
  groupe?: string;
  entrainement: number;
  test: number;
  moyennes: readonly [number, number];
  ecarts: readonly [number, number];
};

function arrondir(valeur: number, c: Caracteristique): number {
  const borne = Math.min(c.max, Math.max(c.min, valeur));
  const decimales = (String(c.pas).split('.')[1] ?? '').length;
  return Number((Math.round(borne / c.pas) * c.pas).toFixed(decimales));
}

function generer(graine: number, caracteristiques: readonly [Caracteristique, Caracteristique], paquets: readonly Paquet[]): Exemple[] {
  const random = createRandom(graine);
  const exemples: Exemple[] = [];
  for (const paquet of paquets) {
    for (let i = 0; i < paquet.entrainement + paquet.test; i++) {
      exemples.push({
        valeurs: [
          arrondir(normal(random, paquet.moyennes[0], paquet.ecarts[0]), caracteristiques[0]),
          arrondir(normal(random, paquet.moyennes[1], paquet.ecarts[1]), caracteristiques[1]),
        ],
        positif: paquet.positif,
        ...(paquet.groupe ? {groupe: paquet.groupe} : {}),
        test: i >= paquet.entrainement,
      });
    }
  }
  return exemples;
}

const poids: Plage = {min: -2, max: 2, pas: 0.1};

/* ---------- Chats et chiens : pour découvrir ---------- */

const animaux = [
  {nom: 'Masse', unite: 'kg', min: 0, max: 45, pas: 0.1},
  {nom: 'Taille', unite: 'cm', min: 10, max: 80, pas: 1},
] as const satisfies readonly [Caracteristique, Caracteristique];

/* ---------- Pommes : les pommes vertes, peu nombreuses à l'entraînement ---------- */

const fruits = [
  {nom: 'Couleur rouge', unite: '%', min: 0, max: 100, pas: 1},
  {nom: 'Fermeté', unite: 'sur 10', min: 0, max: 10, pas: 0.1},
] as const satisfies readonly [Caracteristique, Caracteristique];

/* ---------- Messages : les lettres d'information, peu nombreuses à l'entraînement ---------- */

const messages = [
  {nom: 'Liens', unite: 'liens', min: 0, max: 25, pas: 1},
  {nom: 'Majuscules', unite: '% des mots', min: 0, max: 80, pas: 1},
] as const satisfies readonly [Caracteristique, Caracteristique];

export const JEUX = {
  animaux: {
    titre: 'Chat ou chien ?',
    description: 'Reconnaître un chien d’après sa masse et sa taille au garrot.',
    caracteristiques: animaux,
    classes: {positif: 'Chien', negatif: 'Chat'},
    exemples: generer(11, animaux, [
      {positif: false, entrainement: 20, test: 20, moyennes: [4.5, 25], ecarts: [1.1, 3]},
      {positif: true, entrainement: 20, test: 20, moyennes: [19, 47], ecarts: [9, 12]},
    ]),
    neurone: {plages: {poids, seuil: {min: -100, max: 100, pas: 1}}, depart: {poids: [0.5, 0.5], seuil: 40}},
  },
  fruits: {
    titre: 'Pomme mûre ?',
    description: 'Reconnaître une pomme mûre d’après la couleur rouge de sa peau et sa fermeté.',
    caracteristiques: fruits,
    classes: {positif: 'Mûre', negatif: 'Pas mûre'},
    exemples: generer(27, fruits, [
      {positif: true, groupe: 'Pommes rouges', entrainement: 17, test: 12, moyennes: [78, 5], ecarts: [9, 1.2]},
      {positif: false, groupe: 'Pommes rouges', entrainement: 17, test: 12, moyennes: [38, 6.6], ecarts: [11, 1.2]},
      {positif: true, groupe: 'Pommes vertes', entrainement: 3, test: 8, moyennes: [8, 3.4], ecarts: [5, 0.7]},
      {positif: false, groupe: 'Pommes vertes', entrainement: 3, test: 8, moyennes: [6, 7.8], ecarts: [4, 0.7]},
    ]),
    neurone: {plages: {poids, seuil: {min: -20, max: 20, pas: 0.5}}, depart: {poids: [0.1, 0], seuil: 3}},
  },
  messages: {
    titre: 'Message indésirable ?',
    description: 'Repérer les messages indésirables d’après leur nombre de liens et leur part de mots en majuscules.',
    caracteristiques: messages,
    classes: {positif: 'Indésirable', negatif: 'Légitime'},
    exemples: generer(5, messages, [
      {positif: true, groupe: 'Publicités', entrainement: 18, test: 14, moyennes: [12, 24], ecarts: [4, 9]},
      {positif: false, groupe: 'Messages personnels', entrainement: 19, test: 14, moyennes: [1.5, 10], ecarts: [1.5, 6]},
      {positif: false, groupe: 'Lettres d’information', entrainement: 3, test: 12, moyennes: [14, 6], ecarts: [4, 3]},
    ]),
    neurone: {plages: {poids, seuil: {min: -50, max: 50, pas: 1}}, depart: {poids: [1, 0], seuil: 20}},
  },
} as const satisfies Record<string, JeuDeDonnees>;

export type JeuId = keyof typeof JEUX;

/** Jeu de données d'un composant : identifiant d'un jeu du site, ou jeu fourni par l'enseignant. */
export function jeuDeDonnees(jeu: JeuId | JeuDeDonnees): JeuDeDonnees {
  return typeof jeu === 'string' ? JEUX[jeu] : jeu;
}

/** Libellé d'une caractéristique avec son unité : « Masse (kg) ». */
export function libelle(c: Caracteristique): string {
  return c.unite ? `${c.nom} (${c.unite})` : c.nom;
}
