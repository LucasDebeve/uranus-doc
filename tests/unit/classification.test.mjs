/** Tests des classifieurs des outils d'IA (src/components/IA/commun/) : pnpm test:unit */
import {describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {
  ajusterNeurone,
  classerArbre,
  classerNeurone,
  compter,
  diviser,
  effectifsNoeuds,
  elaguer,
  erreurs,
  feuilleDe,
  feuilles,
  frequencesParLigne,
  frontiereNeurone,
  groupes,
  predictionNoeud,
  regionNoeud,
  seuilPropose,
  sommePonderee,
  tauxReussite,
  zoneNeurone,
} from '../../src/components/IA/commun/classification.ts';
import {createRandom} from '../../src/components/IA/commun/hasard.ts';
import {JEUX} from '../../src/components/IA/commun/donnees.ts';

/** Exemple d'entraînement : [x, y], classe. */
const ex = (x, y, positif, groupe) => ({valeurs: [x, y], positif, test: false, ...(groupe ? {groupe} : {})});

describe('tableau croisé des erreurs', () => {
  // Classifieur « x ≥ 5 » : 2 vrais positifs, 1 faux négatif, 1 faux positif, 3 vrais négatifs.
  const exemples = [ex(6, 0, true), ex(9, 0, true), ex(2, 0, true), ex(7, 0, false), ex(1, 0, false), ex(3, 0, false), ex(4, 0, false)];
  const comptage = compter(exemples, ([x]) => x >= 5);

  test('effectifs : réalité en lignes, prédiction en colonnes', () => {
    assert.deepEqual(comptage, {vraisPositifs: 2, fauxNegatifs: 1, fauxPositifs: 1, vraisNegatifs: 3});
    assert.equal(erreurs(comptage), 2);
    assert.equal(tauxReussite(comptage), 5 / 7);
  });

  test('fréquences calculées par ligne', () => {
    assert.deepEqual(frequencesParLigne(comptage), {vraisPositifs: 2 / 3, fauxNegatifs: 1 / 3, fauxPositifs: 1 / 4, vraisNegatifs: 3 / 4});
    // Ligne sans exemple : pas de fréquence.
    const sansPositif = compter([ex(1, 0, false)], () => false);
    assert.equal(frequencesParLigne(sansPositif).vraisPositifs, null);
    assert.equal(tauxReussite(compter([], () => true)), null);
  });

  test('groupes dans l’ordre d’apparition', () => {
    assert.deepEqual(groupes([ex(0, 0, true, 'B'), ex(0, 0, true), ex(0, 0, false, 'A'), ex(0, 0, true, 'B')]), ['B', 'A']);
  });
});

describe('neurone', () => {
  const neurone = {poids: [2, -1], seuil: 3};

  test('somme pondérée comparée au seuil (seuil atteint : positif)', () => {
    assert.equal(sommePonderee(neurone, [4, 5]), 3);
    assert.equal(classerNeurone(neurone)([4, 5]), true);
    assert.equal(classerNeurone(neurone)([4, 5.1]), false);
  });

  test('l’ajustement automatique ne fait jamais plus d’erreurs, et reste dans les plages', () => {
    const jeu = JEUX.animaux;
    const entrainement = jeu.exemples.filter((e) => !e.test);
    const {depart, plages} = jeu.neurone;
    const ajuste = ajusterNeurone(depart, entrainement, plages, createRandom(1));
    const avant = erreurs(compter(entrainement, classerNeurone(depart)));
    const apres = erreurs(compter(entrainement, classerNeurone(ajuste)));
    assert.ok(apres < avant, `${apres} erreurs après, ${avant} avant`);
    for (const p of ajuste.poids) assert.ok(p >= plages.poids.min && p <= plages.poids.max);
    // Valeurs « rondes » : multiples du pas des curseurs.
    assert.equal(Number((ajuste.poids[0] * 10).toFixed(6)) % 1, 0);
    assert.deepEqual(ajusterNeurone(depart, entrainement, plages, createRandom(1)), ajuste);
  });

  test('zones et frontière dans le rectangle des valeurs', () => {
    const bornes = [[0, 10], [0, 10]];
    const verticale = {poids: [1, 0], seuil: 4}; // x ≥ 4 : positif.
    assert.deepEqual(frontiereNeurone(verticale, bornes), [[4, 0], [4, 10]]);
    assert.deepEqual(zoneNeurone(verticale, bornes, true), [[4, 0], [10, 0], [10, 10], [4, 10]]);
    assert.deepEqual(zoneNeurone(verticale, bornes, false), [[0, 0], [4, 0], [4, 10], [0, 10]]);
    // Droite hors du rectangle : tout est d'un côté.
    const loin = {poids: [1, 0], seuil: 50};
    assert.equal(frontiereNeurone(loin, bornes), null);
    assert.deepEqual(zoneNeurone(loin, bornes, true), []);
    assert.equal(frontiereNeurone({poids: [0, 0], seuil: 1}, bornes), null);
  });
});

describe('arbre de décision', () => {
  // Racine : x < 5 ? Oui → feuille ; non → y < 3 ?
  const arbre = diviser(diviser({}, '', {caracteristique: 0, seuil: 5}), 'n', {caracteristique: 1, seuil: 3});
  const entrainement = [ex(1, 1, false), ex(2, 8, false), ex(3, 2, true), ex(7, 1, false), ex(8, 5, true), ex(9, 9, true)];

  test('chaque exemple descend jusqu’à une feuille (« < seuil » : oui)', () => {
    assert.equal(feuilleDe(arbre, [4.9, 0]), 'o');
    assert.equal(feuilleDe(arbre, [5, 2.9]), 'no');
    assert.equal(feuilleDe(arbre, [5, 3]), 'nn');
    assert.deepEqual(feuilles(arbre), ['o', 'no', 'nn']);
  });

  test('effectifs de chaque nœud et prédiction majoritaire des feuilles', () => {
    const effectifs = effectifsNoeuds(arbre, entrainement);
    assert.deepEqual(effectifs.get(''), {positifs: 3, negatifs: 3});
    assert.deepEqual(effectifs.get('o'), {positifs: 1, negatifs: 2});
    assert.deepEqual(effectifs.get('nn'), {positifs: 2, negatifs: 0});
    assert.equal(predictionNoeud('o', effectifs), false);
    assert.equal(predictionNoeud('nn', effectifs), true);
    const classer = classerArbre(arbre, entrainement);
    assert.equal(classer([9, 9]), true);
    assert.equal(classer([1, 1]), false);
  });

  test('égalité ou feuille vide : prédiction du nœud parent, « négatif » à la racine', () => {
    const effectifs = effectifsNoeuds({'': {caracteristique: 0, seuil: 5}}, [ex(1, 0, true), ex(2, 0, false), ex(6, 0, true)]);
    assert.equal(predictionNoeud('o', effectifs), true); // 1 contre 1 : comme la racine (2 contre 1).
    assert.equal(predictionNoeud('', effectifsNoeuds({}, [ex(1, 0, true), ex(2, 0, false)])), false);
    assert.equal(predictionNoeud('', effectifsNoeuds({}, [])), false);
  });

  test('élaguer un nœud supprime ses questions et celles qui en dépendent', () => {
    assert.deepEqual(elaguer(arbre, 'n'), {'': {caracteristique: 0, seuil: 5}});
    assert.deepEqual(elaguer(arbre, ''), {});
  });

  test('région de chaque nœud et seuil proposé (milieu des valeurs)', () => {
    const bornes = [[0, 10], [0, 10]];
    assert.deepEqual(regionNoeud(arbre, 'no', bornes), [[5, 10], [0, 3]]);
    assert.deepEqual(regionNoeud(arbre, 'o', bornes), [[0, 5], [0, 10]]);
    const plage = {min: 0, max: 10, pas: 0.5};
    assert.equal(seuilPropose(entrainement, 0, plage), 5);
    assert.equal(seuilPropose([ex(1, 0, true), ex(2, 0, true), ex(10, 0, false)], 0, plage), 5.5);
    assert.equal(seuilPropose([], 0, plage), 5);
  });
});

describe('jeux de données', () => {
  test('identiques d’un chargement à l’autre, valeurs dans les bornes', () => {
    for (const jeu of Object.values(JEUX)) {
      assert.ok(jeu.exemples.some((e) => e.test) && jeu.exemples.some((e) => !e.test));
      for (const e of jeu.exemples) {
        e.valeurs.forEach((v, i) => {
          const c = jeu.caracteristiques[i];
          assert.ok(v >= c.min && v <= c.max, `${jeu.titre} : ${v} hors de [${c.min}, ${c.max}]`);
        });
      }
    }
    // Valeurs figées : un changement de générateur modifierait les activités des élèves.
    assert.deepEqual(JEUX.animaux.exemples.slice(0, 2).map((e) => e.valeurs), [[3.2, 22], [2.4, 24]]);
    assert.deepEqual(JEUX.fruits.exemples.slice(0, 2).map((e) => e.valeurs), [[87, 5.1], [79, 5.8]]);
    assert.deepEqual(JEUX.messages.exemples.slice(0, 2).map((e) => e.valeurs), [[13, 19], [11, 10]]);
  });

  test('pommes : une règle sur la couleur, apprise sur des pommes surtout rouges, rate les pommes vertes mûres', () => {
    const jeu = JEUX.fruits;
    const entrainement = jeu.exemples.filter((e) => !e.test);
    const verts = jeu.exemples.filter((e) => e.test && e.groupe === 'Pommes vertes');
    const rouges = jeu.exemples.filter((e) => e.test && e.groupe === 'Pommes rouges');
    const regle = classerArbre({'': {caracteristique: 0, seuil: 60}}, entrainement);
    assert.ok(tauxReussite(compter(rouges, regle)) >= 0.9);
    assert.ok(tauxReussite(compter(verts, regle)) <= 0.6);
    assert.ok(entrainement.filter((e) => e.groupe === 'Pommes vertes').length < verts.length);
  });
});
