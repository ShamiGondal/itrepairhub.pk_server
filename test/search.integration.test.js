import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { POPULAR_SEARCHES } from '../src/utils/searchNormalize.js';

const BASE = process.env.SEARCH_TEST_URL || 'http://localhost:4000';

async function search(params) {
  const url = new URL('/v1/search', BASE);
  for (const [key, value] of Object.entries(params)) {
    if (value != null) url.searchParams.set(key, String(value));
  }
  const response = await fetch(url);
  const body = await response.json();
  return { status: response.status, body };
}

describe('GET /v1/search (integration, read-only)', () => {
  it('responds with the search envelope', async () => {
    const { status, body } = await search({ q: 'laptop', limit: 8 });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.ok(typeof body.total === 'number');
    assert.ok(Array.isArray(body.results));
  });

  it('every popular chip returns at least one live catalog result', async () => {
    for (const chip of POPULAR_SEARCHES) {
      const { status, body } = await search({ q: chip, limit: 8 });
      assert.equal(status, 200, chip);
      assert.ok(
        body.total >= 1 && body.results.length >= 1,
        `expected at least one result for "${chip}", got ${body.total}`
      );
    }
  });

  it('empty query returns no results', async () => {
    const { status, body } = await search({ q: '   ' });
    assert.equal(status, 200);
    assert.equal(body.total, 0);
    assert.deepEqual(body.results, []);
  });

  it('rejects nothing and does not 500 on special characters', async () => {
    const { status, body } = await search({ q: `' " % _ \\ < > ; --` });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.results));
  });
});
