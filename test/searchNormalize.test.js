import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  compactAlphanumeric,
  damerauLevenshtein,
  normalizeText,
  tokenize,
  typoThreshold,
  productSubtitle,
  serviceSubtitle,
  formatRs,
} from '../src/utils/searchNormalize.js';

describe('searchNormalize', () => {
  it('lowercases, trims, collapses spaces, strips punctuation', () => {
    assert.equal(normalizeText('  HP  EliteBook, 840!  '), 'hp elitebook 840');
  });

  it('does not crash on Urdu / non-Latin input', () => {
    assert.equal(normalizeText('لیپ ٹاپ'), 'لیپ ٹاپ');
    assert.ok(Array.isArray(tokenize('لیپ ٹاپ')));
  });

  it('compacts model numbers with dashes and spaces', () => {
    assert.equal(compactAlphanumeric('840 G5'), '840g5');
    assert.equal(compactAlphanumeric('840-g5'), '840g5');
    assert.equal(compactAlphanumeric('840g5'), '840g5');
    assert.equal(compactAlphanumeric('PK-940HA'), 'pk940ha');
    assert.equal(compactAlphanumeric('pk940ha'), 'pk940ha');
  });

  it('tokenizes multi-word queries', () => {
    assert.deepEqual(tokenize('hp 840 g5'), ['hp', '840', 'g5']);
  });

  it('computes Damerau–Levenshtein including transposition', () => {
    assert.equal(damerauLevenshtein('lenvo', 'lenovo'), 1);
    assert.equal(damerauLevenshtein('chargr', 'charger'), 1);
    assert.equal(damerauLevenshtein('ab', 'ba'), 1);
    assert.equal(damerauLevenshtein('lenovo', 'lenovo'), 0);
  });

  it('uses distance ≤1 for 4–7 chars and ≤2 for 8+', () => {
    assert.equal(typoThreshold('lap'), 0);
    assert.equal(typoThreshold('lenvo'), 1);
    assert.equal(typoThreshold('elitebook'), 2);
  });

  it('formats product prices as whole rupees after discount', () => {
    assert.equal(productSubtitle(62050, 0), 'Rs 62,050');
    assert.equal(productSubtitle(10000, 10), 'Rs 9,000');
    assert.equal(formatRs(62050.4), 'Rs 62,050');
  });

  it('formats service subtitles by price_type', () => {
    assert.equal(serviceSubtitle('fixed', 2500), 'Rs 2,500');
    assert.equal(serviceSubtitle('variable', 1500), 'From Rs 1,500');
    assert.equal(serviceSubtitle('variable', 0), 'Price on inspection');
    assert.equal(serviceSubtitle('variable', null), 'Price on inspection');
    assert.equal(serviceSubtitle('fixed', null), 'Price on inspection');
  });
});
