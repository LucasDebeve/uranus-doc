/**
 * Hasard reproductible, partagé par les outils d'IA : avec une même graine, la même suite de
 * nombres, sur le serveur (au build) comme dans le navigateur.
 */

/**
 * Générateur de nombres pseudo-aléatoires entre 0 et 1 (mulberry32). Avec une graine, la suite
 * de tirages est toujours la même ; sans graine, elle dépend du hasard.
 */
export function createRandom(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Nombre tiré selon une loi normale (méthode de Box-Muller). */
export function normal(random: () => number, mean: number, deviation: number): number {
  const u = 1 - random(); // Dans ]0, 1] : le logarithme est défini.
  const v = random();
  return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
