/** Tests du modèle bigramme (src/components/IA/Bigramme/modele.ts) : pnpm test:unit */
import {describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {
  buildModel,
  createRandom,
  describeLikelihood,
  draw,
  formatText,
  likelihood,
  tokenize,
} from '../../src/components/IA/Bigramme/modele.ts';

describe('tokenize', () => {
  test('mots en minuscules, signes de fin de phrase gardés, autres signes ignorés', () => {
    assert.deepEqual(tokenize('Le chat, « gris », dort !\nIl rêve…'), [
      'le', 'chat', 'gris', 'dort', '!', 'il', 'rêve', '.',
    ]);
  });

  test('élisions séparées, mots composés et « aujourd’hui » entiers', () => {
    assert.deepEqual(tokenize("L'herbe qu’il voit aujourd'hui : trempez-la, s'en saisit."), [
      "l'", 'herbe', "qu'", 'il', 'voit', "aujourd'hui", 'trempez-la', "s'", 'en', 'saisit', '.',
    ]);
  });

  test('texte vide', () => {
    assert.deepEqual(tokenize('  , ; « » '), []);
  });
});

describe('buildModel', () => {
  const model = buildModel(tokenize('Le chat mange. Le chat dort. Le chien mange la soupe.'));

  test('mots dans l’ordre de première apparition', () => {
    assert.deepEqual(model.words, ['le', 'chat', 'mange', '.', 'dort', 'chien', 'la', 'soupe']);
  });

  test('mots suivants avec leurs effectifs, du plus fréquent au moins fréquent', () => {
    assert.deepEqual(model.successors.get('le'), [
      {word: 'chat', count: 2, total: 3},
      {word: 'chien', count: 1, total: 3},
    ]);
    // À égalité, ordre d'apparition : « . » (après « mange » la 1re fois) puis « la ».
    assert.deepEqual(model.successors.get('mange'), [
      {word: '.', count: 1, total: 2},
      {word: 'la', count: 1, total: 2},
    ]);
  });

  test('le dernier jeton du corpus n’est suivi de rien', () => {
    assert.deepEqual(buildModel(tokenize('le chat')).successors.get('chat'), []);
  });
});

describe('draw', () => {
  const successors = [
    {word: 'chat', count: 2, total: 3},
    {word: 'chien', count: 1, total: 3},
  ];

  test('le nombre tiré tombe dans la zone d’un mot, proportionnelle à sa fréquence', () => {
    assert.equal(draw(successors, 0).word, 'chat');
    assert.equal(draw(successors, 0.66).word, 'chat');
    assert.equal(draw(successors, 0.67).word, 'chien');
    assert.equal(draw(successors, 0.999).word, 'chien');
  });

  test('sans mot suivant : erreur', () => {
    assert.throws(() => draw([], 0.5));
  });
});

describe('createRandom', () => {
  test('même graine, mêmes tirages, entre 0 et 1', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const values = Array.from({length: 100}, () => a());
    assert.deepEqual(values, Array.from({length: 100}, () => b()));
    assert.ok(values.every((v) => v >= 0 && v < 1));
    assert.notDeepEqual(values, Array.from({length: 100}, createRandom(43)));
  });
});

describe('vraisemblance', () => {
  const model = buildModel(tokenize('Le chat mange. Le chat dort. Le chien mange la soupe.'));

  test('produit des fréquences de chaque passage, simplifié', () => {
    // le → chat (2/3), chat → dort (1/2) : 2/6 = 1/3.
    assert.deepEqual(likelihood(model, ['le', 'chat', 'dort']), {numerator: 1n, denominator: 3n});
    assert.deepEqual(likelihood(model, ['le']), {numerator: 1n, denominator: 1n});
    assert.deepEqual(likelihood(model, ['le', 'soupe']), {numerator: 0n, denominator: 1n});
  });

  test('en mots', () => {
    assert.equal(describeLikelihood({numerator: 2n, denominator: 9n}), '2 chances sur 9');
    assert.equal(describeLikelihood({numerator: 1n, denominator: 3n}), '1 chance sur 3');
    assert.equal(describeLikelihood({numerator: 1n, denominator: 1n}), '1 chance sur 1 (c’est le seul texte possible)');
    assert.equal(describeLikelihood({numerator: 1n, denominator: 4537n}), 'environ 1 chance sur 4 500');
    assert.equal(describeLikelihood({numerator: 1n, denominator: 10n ** 12n}), 'moins d’une chance sur un milliard');
  });
});

describe('formatText', () => {
  test('majuscules en début de phrase, espaces à la française', () => {
    assert.equal(formatText(['le', 'chat', 'dort', '.', "l'", 'eau', 'coule', '!', 'où', '?']), "Le chat dort. L'eau coule ! Où ?");
  });
});
