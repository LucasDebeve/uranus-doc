/**
 * Classifieurs à deux classes et deux caractéristiques (programme de SNT) : comptage des erreurs,
 * neurone artificiel, arbre de décision.
 *
 * Module sans accès au navigateur : testé dans tests/unit/classification.test.mjs.
 */

/** Un exemple étiqueté : ses deux caractéristiques, sa classe réelle, son groupe éventuel. */
export type Exemple = {
  /** Valeurs des deux caractéristiques. */
  valeurs: readonly [number, number];
  /** Classe réelle : true pour la classe « positive » du jeu de données. */
  positif: boolean;
  /** Groupe (pour étudier les biais) : « Pommes vertes »… */
  groupe?: string;
  /** Exemple de test (mis de côté pendant l'apprentissage) ou d'entraînement. */
  test: boolean;
};

export type Classifieur = (valeurs: readonly [number, number]) => boolean;

/* ---------- Tableau croisé des erreurs ---------- */

/** Effectifs du tableau croisé des erreurs (réalité en lignes, prédiction en colonnes). */
export type Comptage = {
  /** Positifs prédits positifs. */
  vraisPositifs: number;
  /** Positifs prédits négatifs (erreur). */
  fauxNegatifs: number;
  /** Négatifs prédits positifs (erreur). */
  fauxPositifs: number;
  /** Négatifs prédits négatifs. */
  vraisNegatifs: number;
};

export function compter(exemples: readonly Exemple[], classer: Classifieur): Comptage {
  const comptage: Comptage = {vraisPositifs: 0, fauxNegatifs: 0, fauxPositifs: 0, vraisNegatifs: 0};
  for (const exemple of exemples) {
    const predit = classer(exemple.valeurs);
    if (exemple.positif) comptage[predit ? 'vraisPositifs' : 'fauxNegatifs']++;
    else comptage[predit ? 'fauxPositifs' : 'vraisNegatifs']++;
  }
  return comptage;
}

export function total(c: Comptage): number {
  return c.vraisPositifs + c.fauxNegatifs + c.fauxPositifs + c.vraisNegatifs;
}

export function erreurs(c: Comptage): number {
  return c.fauxNegatifs + c.fauxPositifs;
}

/** Part des exemples bien classés (null s'il n'y a aucun exemple). */
export function tauxReussite(c: Comptage): number | null {
  const n = total(c);
  return n === 0 ? null : (c.vraisPositifs + c.vraisNegatifs) / n;
}

/**
 * Fréquences par ligne : parmi les exemples réellement positifs (puis négatifs), la part de chaque
 * prédiction. null pour une ligne sans exemple.
 */
export function frequencesParLigne(c: Comptage): Record<keyof Comptage, number | null> {
  const positifs = c.vraisPositifs + c.fauxNegatifs;
  const negatifs = c.fauxPositifs + c.vraisNegatifs;
  const part = (n: number, sur: number) => (sur === 0 ? null : n / sur);
  return {
    vraisPositifs: part(c.vraisPositifs, positifs),
    fauxNegatifs: part(c.fauxNegatifs, positifs),
    fauxPositifs: part(c.fauxPositifs, negatifs),
    vraisNegatifs: part(c.vraisNegatifs, negatifs),
  };
}

/** Groupes présents, dans l'ordre de leur première apparition. */
export function groupes(exemples: readonly Exemple[]): string[] {
  return [...new Set(exemples.flatMap((e) => (e.groupe ? [e.groupe] : [])))];
}

/* ---------- Neurone artificiel ---------- */

/** Paramètres d'un neurone : un poids par entrée et un seuil. */
export type Neurone = {poids: readonly [number, number]; seuil: number};

/** Somme pondérée des entrées. */
export function sommePonderee(neurone: Neurone, valeurs: readonly [number, number]): number {
  return neurone.poids[0] * valeurs[0] + neurone.poids[1] * valeurs[1];
}

/** Le neurone répond « positif » si la somme pondérée atteint le seuil. */
export function classerNeurone(neurone: Neurone): Classifieur {
  return (valeurs) => sommePonderee(neurone, valeurs) >= neurone.seuil;
}

export type Plage = {min: number; max: number; pas: number};

export type PlagesNeurone = {poids: Plage; seuil: Plage};

function arrondir(valeur: number, plage: Plage): number {
  const borne = Math.min(plage.max, Math.max(plage.min, valeur));
  const n = Math.round((borne - plage.min) / plage.pas);
  // Arrondi au nombre de décimales du pas : pas de 0,30000000000000004.
  const decimales = (String(plage.pas).split('.')[1] ?? '').length;
  return Number((plage.min + n * plage.pas).toFixed(decimales));
}

/**
 * Ajustement automatique des paramètres (l'« apprentissage », hors programme : l'outil le fait).
 * Recherche locale : on essaie de petites modifications des poids et du seuil, et on garde
 * celles qui ne font pas plus d'erreurs sur les données d'entraînement.
 */
export function ajusterNeurone(
  depart: Neurone,
  entrainement: readonly Exemple[],
  plages: PlagesNeurone,
  random: () => number,
  essais = 4000,
): Neurone {
  const nbErreurs = (n: Neurone) => erreurs(compter(entrainement, classerNeurone(n)));
  let courant = depart;
  let erreursCourant = nbErreurs(courant);
  let meilleur = courant;
  let erreursMeilleur = erreursCourant;

  for (let i = 0; i < essais && erreursMeilleur > 0; i++) {
    // Amplitude décroissante : de grands pas au début, puis des réglages fins.
    const amplitude = 0.5 * (1 - i / essais) + 0.02;
    const bouger = (valeur: number, plage: Plage) =>
      arrondir(valeur + (random() * 2 - 1) * amplitude * (plage.max - plage.min), plage);
    const choix = Math.floor(random() * 3);
    const essai: Neurone = {
      poids: [
        choix === 0 ? bouger(courant.poids[0], plages.poids) : courant.poids[0],
        choix === 1 ? bouger(courant.poids[1], plages.poids) : courant.poids[1],
      ],
      seuil: choix === 2 ? bouger(courant.seuil, plages.seuil) : courant.seuil,
    };
    const erreursEssai = nbErreurs(essai);
    if (erreursEssai <= erreursCourant) {
      courant = essai;
      erreursCourant = erreursEssai;
      if (erreursEssai < erreursMeilleur) {
        meilleur = essai;
        erreursMeilleur = erreursEssai;
      }
    }
  }
  return meilleur;
}

/* ---------- Arbre de décision ---------- */

/** Question posée par un nœud : « caractéristique < seuil ? ». */
export type Division = {caracteristique: 0 | 1; seuil: number};

/**
 * Arbre décrit par ses questions, repérées par le chemin qui mène à elles depuis la racine :
 * '' pour la racine, 'o' pour la réponse « oui » à la racine, 'on' pour « oui » puis « non »…
 * Un chemin sans question est une feuille.
 */
export type Arbre = Readonly<Record<string, Division>>;

export const RACINE = '';

/** Feuille atteinte par un exemple. */
export function feuilleDe(arbre: Arbre, valeurs: readonly [number, number]): string {
  let chemin = RACINE;
  for (let division = arbre[chemin]; division; division = arbre[chemin]) {
    chemin += valeurs[division.caracteristique] < division.seuil ? 'o' : 'n';
  }
  return chemin;
}

export type EffectifsNoeud = {positifs: number; negatifs: number};

/** Nombre d'exemples de chaque classe qui passent par chaque nœud (feuilles comprises). */
export function effectifsNoeuds(arbre: Arbre, exemples: readonly Exemple[]): Map<string, EffectifsNoeud> {
  const effectifs = new Map<string, EffectifsNoeud>();
  const ajouter = (chemin: string, positif: boolean) => {
    const e = effectifs.get(chemin) ?? {positifs: 0, negatifs: 0};
    if (positif) e.positifs++;
    else e.negatifs++;
    effectifs.set(chemin, e);
  };
  for (const exemple of exemples) {
    const feuille = feuilleDe(arbre, exemple.valeurs);
    for (let i = 0; i <= feuille.length; i++) ajouter(feuille.slice(0, i), exemple.positif);
  }
  return effectifs;
}

/**
 * Prédiction d'un nœud : la classe la plus fréquente parmi ses exemples d'entraînement.
 * À égalité (ou sans exemple), celle du nœud parent ; à la racine, « négatif ».
 */
export function predictionNoeud(chemin: string, effectifs: ReadonlyMap<string, EffectifsNoeud>): boolean {
  const e = effectifs.get(chemin);
  if (e && e.positifs !== e.negatifs) return e.positifs > e.negatifs;
  return chemin === RACINE ? false : predictionNoeud(chemin.slice(0, -1), effectifs);
}

/** Classifieur défini par un arbre et les exemples d'entraînement qui fixent ses feuilles. */
export function classerArbre(arbre: Arbre, entrainement: readonly Exemple[]): Classifieur {
  const effectifs = effectifsNoeuds(arbre, entrainement);
  return (valeurs) => predictionNoeud(feuilleDe(arbre, valeurs), effectifs);
}

/** Ajoute (ou remplace) la question d'un nœud. */
export function diviser(arbre: Arbre, chemin: string, division: Division): Arbre {
  return {...arbre, [chemin]: division};
}

/** Supprime la question d'un nœud et tout ce qui en dépend : il redevient une feuille. */
export function elaguer(arbre: Arbre, chemin: string): Arbre {
  return Object.fromEntries(Object.entries(arbre).filter(([c]) => !c.startsWith(chemin)));
}

/** Profondeur d'un nœud : nombre de questions posées pour l'atteindre. */
export function profondeur(chemin: string): number {
  return chemin.length;
}

/**
 * Seuil proposé pour une nouvelle question : le milieu des valeurs des exemples du nœud. Un point
 * de départ neutre (pas le meilleur seuil) : c'est à l'élève de le régler.
 */
export function seuilPropose(exemples: readonly Exemple[], caracteristique: 0 | 1, plage: Plage): number {
  const valeurs = exemples.map((e) => e.valeurs[caracteristique]);
  if (valeurs.length === 0) return arrondir((plage.min + plage.max) / 2, plage);
  return arrondir((Math.min(...valeurs) + Math.max(...valeurs)) / 2, plage);
}

export {arrondir as arrondirDansPlage};

/* ---------- Géométrie (pour le nuage de points) ---------- */

export type Point = readonly [number, number];

/** Rectangle des valeurs possibles : [min, max] de chaque caractéristique. */
export type Bornes = readonly [readonly [number, number], readonly [number, number]];

function coins([[x0, x1], [y0, y1]]: Bornes): Point[] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/**
 * Partie du rectangle où le neurone répond `positif` (ou l'inverse) : un polygone, vide si le
 * neurone répond partout l'inverse (découpe du rectangle par la droite somme = seuil).
 */
export function zoneNeurone(neurone: Neurone, bornes: Bornes, positif: boolean): Point[] {
  const cote = (p: Point) => (sommePonderee(neurone, p) - neurone.seuil) * (positif ? 1 : -1);
  const polygone = coins(bornes);
  const resultat: Point[] = [];
  polygone.forEach((a, i) => {
    const b = polygone[(i + 1) % polygone.length];
    const ca = cote(a);
    const cb = cote(b);
    if (ca >= 0) resultat.push(a);
    if ((ca >= 0) !== (cb >= 0)) {
      const t = ca / (ca - cb);
      resultat.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  });
  return resultat;
}

/** Segment de la droite « somme = seuil » visible dans le rectangle (null si elle n'y passe pas). */
export function frontiereNeurone(neurone: Neurone, bornes: Bornes): readonly [Point, Point] | null {
  const [w1, w2] = neurone.poids;
  if (w1 === 0 && w2 === 0) return null;
  const [[x0, x1], [y0, y1]] = bornes;
  const points: Point[] = [];
  const ajouter = (p: Point) => {
    const dedans = p[0] >= x0 - 1e-9 && p[0] <= x1 + 1e-9 && p[1] >= y0 - 1e-9 && p[1] <= y1 + 1e-9;
    if (dedans && !points.some((q) => Math.abs(q[0] - p[0]) < 1e-9 && Math.abs(q[1] - p[1]) < 1e-9)) points.push(p);
  };
  if (w2 !== 0) {
    for (const x of [x0, x1]) ajouter([x, (neurone.seuil - w1 * x) / w2]);
  }
  if (w1 !== 0) {
    for (const y of [y0, y1]) ajouter([(neurone.seuil - w2 * y) / w1, y]);
  }
  return points.length >= 2 ? [points[0], points[1]] : null;
}

/** Chemins des feuilles de l'arbre, de gauche (« oui ») à droite (« non »). */
export function feuilles(arbre: Arbre, chemin = RACINE): string[] {
  return arbre[chemin] ? [...feuilles(arbre, `${chemin}o`), ...feuilles(arbre, `${chemin}n`)] : [chemin];
}

/** Partie du rectangle qui correspond à un nœud : les réponses aux questions qui y mènent. */
export function regionNoeud(arbre: Arbre, chemin: string, bornes: Bornes): Bornes {
  const region: [number, number][] = [[...bornes[0]], [...bornes[1]]];
  for (let i = 0; i < chemin.length; i++) {
    const division = arbre[chemin.slice(0, i)];
    const [min, max] = region[division.caracteristique];
    region[division.caracteristique] =
      chemin[i] === 'o' ? [min, Math.min(max, division.seuil)] : [Math.max(min, division.seuil), max];
  }
  return [region[0], region[1]];
}
