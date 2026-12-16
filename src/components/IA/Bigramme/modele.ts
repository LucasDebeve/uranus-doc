/**
 * Modèle bigramme : un jeton est un mot (ou un signe de fin de phrase), et le mot suivant ne
 * dépend que du mot précédent. Le modèle n'est qu'un tableau de fréquences observées dans un corpus.
 *
 * Module sans accès au navigateur : testé dans tests/unit/bigramme.test.mjs.
 */

/** Signes qui terminent une phrase : ce sont des jetons à part entière. */
export const SENTENCE_END = ['.', '!', '?'] as const;
const ENDS: ReadonlySet<string> = new Set(SENTENCE_END);

/**
 * Mots élidés séparés du mot qui suit : « l'herbe » → « l' » + « herbe ». Une liste fermée :
 * « aujourd'hui » ou « presqu'île » restent entiers.
 */
const ELISION = /^(c|d|j|l|m|n|s|t|qu|jusqu|lorsqu|puisqu|quoiqu)'(.+)$/;
/** Un mot (lettres, chiffres, traits d'union et apostrophes internes) ou un signe de fin de phrase. */
const TOKEN = /[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*|[.!?]/gu;

/**
 * Découpe un texte en jetons : mots en minuscules et signes de fin de phrase.
 * Les autres signes (virgules, guillemets, tirets…) et les retours à la ligne sont ignorés.
 */
export function tokenize(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/[’‘`ʼ]/g, '\'')
    .replace(/…/g, '.');
  const tokens: string[] = [];
  for (const [word] of normalized.matchAll(TOKEN)) {
    let rest = word;
    let elided = ELISION.exec(rest);
    while (elided) {
      tokens.push(`${elided[1]}'`);
      rest = elided[2];
      elided = ELISION.exec(rest);
    }
    tokens.push(rest);
  }
  return tokens;
}

export function isSentenceEnd(token: string): boolean {
  return ENDS.has(token);
}

/** Un mot qui suit un autre mot dans le corpus. */
export type Successor = {
  word: string;
  /** Nombre de fois où il suit le mot dans le corpus. */
  count: number;
  /** Nombre de fois où le mot est suivi d'un autre mot (somme des `count`). */
  total: number;
};

export type BigramModel = {
  tokens: readonly string[];
  /** Mots différents, dans l'ordre de leur première apparition. */
  words: readonly string[];
  /** Mots qui suivent chaque mot, du plus fréquent au moins fréquent (puis par ordre d'apparition). */
  successors: ReadonlyMap<string, readonly Successor[]>;
};

/** Construit le tableau des mots qui suivent chaque mot, avec leur nombre d'apparitions. */
export function buildModel(tokens: readonly string[]): BigramModel {
  const counts = new Map<string, Map<string, number>>();
  for (const word of tokens) if (!counts.has(word)) counts.set(word, new Map());
  for (let i = 0; i + 1 < tokens.length; i++) {
    const next = counts.get(tokens[i])!;
    next.set(tokens[i + 1], (next.get(tokens[i + 1]) ?? 0) + 1);
  }

  const successors = new Map<string, Successor[]>();
  for (const [word, next] of counts) {
    const total = [...next.values()].reduce((sum, count) => sum + count, 0);
    // Tri stable : à égalité, l'ordre d'apparition dans le corpus est conservé.
    const list = [...next].map(([nextWord, count]) => ({word: nextWord, count, total}));
    successors.set(word, list.sort((a, b) => b.count - a.count));
  }
  return {tokens, words: [...counts.keys()], successors};
}

/**
 * Choisit un mot suivant : `random` (entre 0 et 1) tombe dans la zone d'un des mots, de largeur
 * proportionnelle à sa fréquence.
 */
export function draw(successors: readonly Successor[], random: number): Successor {
  if (successors.length === 0) throw new Error('Aucun mot suivant.');
  let cumulated = 0;
  for (const successor of successors) {
    cumulated += successor.count;
    if (random * successor.total < cumulated) return successor;
  }
  return successors[successors.length - 1];
}

/** Hasard reproductible avec une graine (partagé par les outils d'IA). */
export {createRandom} from '../commun/hasard.ts';

/* ---------- Vraisemblance ---------- */

export type Fraction = {numerator: bigint; denominator: bigint};

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/**
 * Vraisemblance d'un texte selon le modèle, à partir de son premier mot : produit des fréquences
 * de chaque passage d'un mot au suivant (fraction exacte, simplifiée). 0 si un passage n'existe pas.
 */
export function likelihood(model: BigramModel, tokens: readonly string[]): Fraction {
  let numerator = 1n;
  let denominator = 1n;
  for (let i = 0; i + 1 < tokens.length; i++) {
    const successor = model.successors.get(tokens[i])?.find((s) => s.word === tokens[i + 1]);
    if (!successor) return {numerator: 0n, denominator: 1n};
    numerator *= BigInt(successor.count);
    denominator *= BigInt(successor.total);
    const divisor = gcd(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
  }
  return {numerator, denominator};
}

const GROUPED = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 0});

/** Vraisemblance en mots : « 2 chances sur 9 », « environ 1 chance sur 4 500 »… */
export function describeLikelihood({numerator, denominator}: Fraction): string {
  if (numerator === 0n) return 'impossible';
  if (numerator === denominator) return '1 chance sur 1 (c’est le seul texte possible)';
  if (denominator <= 1000n) {
    return `${numerator} chance${numerator > 1n ? 's' : ''} sur ${GROUPED.format(denominator)}`;
  }
  const oneIn = Number(denominator) / Number(numerator);
  if (oneIn >= 1e9) return 'moins d’une chance sur un milliard';
  // Deux chiffres significatifs suffisent : « environ 1 chance sur 4 500 ».
  const rounded = Number(oneIn.toPrecision(2));
  return `environ 1 chance sur ${GROUPED.format(rounded)}`;
}

/* ---------- Affichage d'un texte généré ---------- */

const NARROW_NBSP = ' ';

export type DisplayToken = {
  /** Jeton tel qu'il s'affiche (majuscule en début de phrase). */
  text: string;
  /** Espace à placer avant lui. */
  before: string;
};

/**
 * Remet en forme une suite de jetons : majuscule en début de phrase, pas d'espace avant un point
 * ni après une apostrophe, espace fine avant « ! » et « ? ».
 */
export function displayTokens(tokens: readonly string[]): DisplayToken[] {
  return tokens.map((token, index) => {
    const previous = tokens[index - 1];
    const startsSentence = previous === undefined || isSentenceEnd(previous);
    const text = startsSentence && !isSentenceEnd(token) ? token.charAt(0).toUpperCase() + token.slice(1) : token;
    let before = ' ';
    if (previous === undefined || token === '.' || previous.endsWith('\'')) before = '';
    else if (token === '!' || token === '?') before = NARROW_NBSP;
    return {text, before};
  });
}

/** Texte généré, sous forme de chaîne. */
export function formatText(tokens: readonly string[]): string {
  return displayTokens(tokens)
    .map(({text, before}) => before + text)
    .join('');
}
