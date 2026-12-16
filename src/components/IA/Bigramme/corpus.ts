/**
 * Corpus proposés par le composant Bigramme : textes du domaine public ou écrits pour le site.
 * Courts exprès : on doit pouvoir construire leur tableau à la main.
 */
export type Corpus = {
  titre: string;
  /** Auteur, date ou origine du texte. */
  source?: string;
  texte: string;
};

export const CORPUS = {
  phrases: {
    titre: 'Petites phrases',
    source: 'écrit pour l’exemple',
    texte: `Le chat mange. Le chat dort. Le chien mange la soupe. La souris mange le fromage. Le chien dort.`,
  },
  comptine: {
    titre: 'Une souris verte',
    source: 'comptine traditionnelle',
    texte: `Une souris verte
Qui courait dans l'herbe,
Je l'attrape par la queue,
Je la montre à ces messieurs.
Ces messieurs me disent :
Trempez-la dans l'huile,
Trempez-la dans l'eau,
Ça fera un escargot tout chaud.`,
  },
  meteo: {
    titre: 'Bulletins météo',
    source: 'écrits pour l’exemple',
    texte: `Demain, le temps sera ensoleillé sur la Bretagne. Le vent sera faible sur la côte.
Demain, le ciel sera nuageux sur les Alpes. La pluie sera forte sur la côte.
Le temps sera doux dans le Sud. Demain, le vent sera fort sur les Alpes.
Le ciel sera gris sur la Bretagne. La neige sera abondante sur les Alpes.`,
  },
  fable: {
    titre: 'Le Corbeau et le Renard',
    source: 'Jean de La Fontaine, 1668',
    texte: `Maître Corbeau, sur un arbre perché,
Tenait en son bec un fromage.
Maître Renard, par l'odeur alléché,
Lui tint à peu près ce langage :
« Hé ! bonjour, Monsieur du Corbeau.
Que vous êtes joli ! que vous me semblez beau !
Sans mentir, si votre ramage
Se rapporte à votre plumage,
Vous êtes le Phénix des hôtes de ces bois. »
À ces mots le Corbeau ne se sent pas de joie ;
Et pour montrer sa belle voix,
Il ouvre un large bec, laisse tomber sa proie.
Le Renard s'en saisit, et dit : « Mon bon Monsieur,
Apprenez que tout flatteur
Vit aux dépens de celui qui l'écoute :
Cette leçon vaut bien un fromage, sans doute. »
Le Corbeau, honteux et confus,
Jura, mais un peu tard, qu'on ne l'y prendrait plus.`,
  },
  poeme: {
    titre: 'Demain, dès l’aube',
    source: 'Victor Hugo, 1856',
    texte: `Demain, dès l'aube, à l'heure où blanchit la campagne,
Je partirai. Vois-tu, je sais que tu m'attends.
J'irai par la forêt, j'irai par la montagne.
Je ne puis demeurer loin de toi plus longtemps.

Je marcherai les yeux fixés sur mes pensées,
Sans rien voir au dehors, sans entendre aucun bruit,
Seul, inconnu, le dos courbé, les mains croisées,
Triste, et le jour pour moi sera comme la nuit.

Je ne regarderai ni l'or du soir qui tombe,
Ni les voiles au loin descendant vers Harfleur,
Et quand j'arriverai, je mettrai sur ta tombe
Un bouquet de houx vert et de bruyère en fleur.`,
  },
} as const satisfies Record<string, Corpus>;

export type CorpusId = keyof typeof CORPUS;

export const CORPUS_IDS = Object.keys(CORPUS) as CorpusId[];
