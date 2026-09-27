import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildVocab, prepareItem, rankSearch, RANK } from '../src/utils/searchRank.js';
import { POPULAR_SEARCHES } from '../src/utils/searchNormalize.js';

function catalog(rows) {
  const items = rows.map(prepareItem);
  return { items, vocab: buildVocab(items) };
}

const FIXTURE = catalog([
  {
    id: 1,
    type: 'product',
    title: 'HP EliteBook 840 G5, Core i5 8th Gen, 16GB',
    sku: '840-G5',
    short_description: 'Business ultrabook with 16GB RAM',
    category: 'HP Laptops',
    slug: 'hp-elitebook-840-g5',
    url: '/products/hp-elitebook-840-g5',
    price: 62050,
    discount_percentage: 0,
    stock_quantity: 4,
    review_count: 12,
    created_at: '2026-01-10T00:00:00Z',
    image: null,
  },
  {
    id: 2,
    type: 'product',
    title: 'Lenovo ThinkPad T14 Gen 3',
    sku: 'T14-G3',
    short_description: 'Lenovo enterprise laptop',
    category: 'Lenovo Laptops',
    slug: 'lenovo-thinkpad-t14',
    url: '/products/lenovo-thinkpad-t14',
    price: 90200,
    discount_percentage: 0,
    stock_quantity: 0,
    review_count: 8,
    created_at: '2026-02-01T00:00:00Z',
    image: null,
  },
  {
    id: 3,
    type: 'product',
    title: 'A4Tech PK-940HA Webcam',
    sku: 'PK-940HA',
    short_description: '1080p webcam',
    category: 'Webcams / Computer Camera',
    slug: 'a4tech-pk-940ha',
    url: '/products/a4tech-pk-940ha',
    price: 4500,
    discount_percentage: 10,
    stock_quantity: 7,
    review_count: 3,
    created_at: '2026-03-01T00:00:00Z',
    image: null,
  },
  {
    id: 4,
    type: 'product',
    title: '65W PD Trio Charger',
    sku: 'CHG-65W',
    short_description: 'GaN wall charger',
    category: 'Fast Chargers & Adapters',
    slug: '65w-pd-trio-charger',
    url: '/products/65w-pd-trio-charger',
    price: 3780,
    discount_percentage: 0,
    stock_quantity: 20,
    review_count: 5,
    created_at: '2026-04-01T00:00:00Z',
    image: null,
  },
  {
    id: 5,
    type: 'product',
    title: 'GOAT GEN GPOD Elite Pro Earbuds',
    sku: 'GPOD-ELITE',
    short_description: 'Wireless earbuds',
    category: 'Wireless Earbuds & Earphones',
    slug: 'goat-gpod-elite',
    url: '/products/goat-gpod-elite',
    price: 6650,
    discount_percentage: 0,
    stock_quantity: 9,
    review_count: 2,
    created_at: '2026-05-01T00:00:00Z',
    image: null,
  },
  {
    id: 6,
    type: 'product',
    title: 'Ergo Pro Office & Gaming Chair',
    sku: 'CHAIR-01',
    short_description: 'Racing chair',
    category: 'Office & Gaming Chairs',
    slug: 'ergo-pro-chair',
    url: '/products/ergo-pro-chair',
    price: 18000,
    discount_percentage: 0,
    stock_quantity: 3,
    review_count: 1,
    created_at: '2026-06-01T00:00:00Z',
    image: null,
  },
  {
    id: 7,
    type: 'product',
    title: 'IMOU Ranger 2 5MP Wi-Fi Camera',
    sku: 'IMOU-R2',
    short_description: 'Indoor CCTV camera',
    category: 'CCTV Security Cameras',
    slug: 'imou-ranger-2',
    url: '/products/imou-ranger-2',
    price: 9900,
    discount_percentage: 0,
    stock_quantity: 11,
    review_count: 6,
    created_at: '2026-07-01T00:00:00Z',
    image: null,
  },
  {
    id: 10,
    type: 'service',
    title: 'Laptop screen replacement',
    sku: '',
    short_description: 'Free pick and drop laptop panel swap',
    category: 'Professional Laptop Repairing Services',
    slug: 'laptop-screen-replacement',
    url: '/services/laptop-screen-replacement',
    price: 0,
    price_type: 'variable',
    review_count: 20,
    image: null,
  },
  {
    id: 11,
    type: 'service',
    title: 'Mobile screen repair',
    sku: '',
    short_description: 'Cracked glass repair',
    category: 'Expert Mobile Repairing Services',
    slug: 'mobile-screen-repair',
    url: '/services/mobile-screen-repair',
    price: 2500,
    price_type: 'fixed',
    review_count: 4,
    image: null,
  },
  {
    id: 99,
    type: 'product',
    title: 'Hidden Draft Gadget',
    sku: 'DRAFT',
    short_description: 'Should never be searched because inactive items are not indexed',
    category: 'HP Laptops',
    slug: 'hidden-draft',
    url: '/products/hidden-draft',
    price: 1,
    discount_percentage: 0,
    stock_quantity: 99,
    review_count: 99,
    created_at: '2026-08-01T00:00:00Z',
    image: null,
    // Not loaded into a live index (is_active=0). Included here only when tests opt in.
    _inactive: true,
  },
]);

const LIVE = {
  items: FIXTURE.items.filter((item) => !item._inactive),
  vocab: buildVocab(FIXTURE.items.filter((item) => !item._inactive)),
};

function titles(result) {
  return result.results.map((r) => r.title);
}

describe('rankSearch', () => {
  it('exact title match ranks first', () => {
    const { results } = rankSearch(LIVE, 'Lenovo ThinkPad T14 Gen 3', { type: 'all', limit: 8, page: 1 });
    assert.equal(results[0].title, 'Lenovo ThinkPad T14 Gen 3');
  });

  it('prefix "lap" matches laptops and laptop repair', () => {
    const { results, total } = rankSearch(LIVE, 'lap', { type: 'all', limit: 8, page: 1 });
    assert.ok(total >= 2);
    assert.ok(titles({ results }).some((t) => /laptop/i.test(t)));
  });

  it('prefix "elite" matches EliteBook', () => {
    const { results } = rankSearch(LIVE, 'elite', { type: 'all', limit: 8, page: 1 });
    assert.ok(results.some((r) => /EliteBook/i.test(r.title)));
  });

  it('multi-word query requires every word (hp 840 g5)', () => {
    const { results } = rankSearch(LIVE, 'hp 840 g5', { type: 'all', limit: 8, page: 1 });
    assert.equal(results.length, 1);
    assert.match(results[0].title, /840 G5/);
  });

  it('matches model numbers with and without dashes/spaces', () => {
    for (const q of ['840g5', '840 G5', '840-g5']) {
      const { results } = rankSearch(LIVE, q, { type: 'all', limit: 8, page: 1 });
      assert.ok(results.some((r) => /840 G5/.test(r.title)), `expected 840 G5 for ${q}`);
    }
    for (const q of ['pk-940ha', 'pk940ha', 'PK-940HA']) {
      const { results } = rankSearch(LIVE, q, { type: 'all', limit: 8, page: 1 });
      assert.ok(results.some((r) => /PK-940HA/.test(r.title)), `expected PK-940HA for ${q}`);
    }
  });

  it('tolerates typos lenvo → Lenovo and chargr → charger', () => {
    const lenovo = rankSearch(LIVE, 'lenvo', { type: 'all', limit: 8, page: 1 });
    assert.ok(lenovo.results.some((r) => /Lenovo/i.test(r.title)));
    const charger = rankSearch(LIVE, 'chargr', { type: 'all', limit: 8, page: 1 });
    assert.ok(charger.results.some((r) => /Charger/i.test(r.title)));
  });

  it('type=product excludes services and type=service excludes products', () => {
    const products = rankSearch(LIVE, 'screen', { type: 'product', limit: 20, page: 1 });
    assert.ok(products.results.every((r) => r.type === 'product'));
    const services = rankSearch(LIVE, 'screen', { type: 'service', limit: 20, page: 1 });
    assert.ok(services.results.length >= 1);
    assert.ok(services.results.every((r) => r.type === 'service'));
  });

  it('paginates deterministically', () => {
    const page1 = rankSearch(LIVE, 'laptop', { type: 'all', limit: 1, page: 1 });
    const page2 = rankSearch(LIVE, 'laptop', { type: 'all', limit: 1, page: 2 });
    assert.ok(page1.total >= 2);
    assert.equal(page1.results.length, 1);
    assert.equal(page2.results.length, 1);
    assert.notEqual(page1.results[0].id, page2.results[0].id);
  });

  it('returns empty results for empty / whitespace queries', () => {
    assert.equal(rankSearch(LIVE, '', { type: 'all', limit: 8, page: 1 }).total, 0);
    assert.equal(rankSearch(LIVE, '   ', { type: 'all', limit: 8, page: 1 }).total, 0);
  });

  it('does not throw on special characters', () => {
    const q = `' " % _ \\ < > ; --`;
    const result = rankSearch(LIVE, q, { type: 'all', limit: 8, page: 1 });
    assert.equal(result.total, 0);
    assert.ok(Array.isArray(result.results));
  });

  it('unpublished items are not in the live index so they never appear', () => {
    const { results } = rankSearch(LIVE, 'Hidden Draft Gadget', { type: 'all', limit: 8, page: 1 });
    assert.equal(results.length, 0);
    const withDraft = catalog([...LIVE.items, FIXTURE.items.find((i) => i._inactive)]);
    const leaked = rankSearch(withDraft, 'Hidden Draft Gadget', { type: 'all', limit: 8, page: 1 });
    assert.equal(leaked.results[0].title, 'Hidden Draft Gadget');
  });

  it('out-of-stock products rank below in-stock when otherwise tied', () => {
    const stocked = prepareItem({
      id: 201,
      type: 'product',
      title: 'Same Title Widget',
      sku: 'STK',
      short_description: '',
      category: 'USB Hubs & Adapters',
      slug: 'in-stock-widget',
      url: '/products/in-stock-widget',
      price: 100,
      discount_percentage: 0,
      stock_quantity: 5,
      review_count: 0,
      created_at: '2026-01-01T00:00:00Z',
    });
    const oos = prepareItem({
      id: 202,
      type: 'product',
      title: 'Same Title Widget',
      sku: 'OOS',
      short_description: '',
      category: 'USB Hubs & Adapters',
      slug: 'oos-widget',
      url: '/products/oos-widget',
      price: 100,
      discount_percentage: 0,
      stock_quantity: 0,
      review_count: 0,
      created_at: '2026-12-01T00:00:00Z',
    });
    const idx = { items: [oos, stocked], vocab: buildVocab([oos, stocked]) };
    const { results } = rankSearch(idx, 'Same Title Widget', { type: 'product', limit: 8, page: 1 });
    assert.equal(results[0].id, '201');
    assert.equal(results[0].inStock, true);
    assert.equal(results[1].inStock, false);
  });

  it('returns both products and services for a shared term', () => {
    const { results } = rankSearch(LIVE, 'screen', { type: 'all', limit: 20, page: 1 });
    const types = new Set(results.map((r) => r.type));
    assert.ok(types.has('service'));
    assert.ok(results.some((r) => r.type === 'service' && /Laptop screen/i.test(r.title)));
  });

  it('sets product inStock and omits it on services', () => {
    const product = rankSearch(LIVE, 'ThinkPad', { type: 'product', limit: 1, page: 1 }).results[0];
    assert.equal(product.inStock, false);
    const service = rankSearch(LIVE, 'Mobile screen', { type: 'service', limit: 1, page: 1 }).results[0];
    assert.equal('inStock' in service, false);
  });

  it('formats subtitles for discounted products and variable services', () => {
    const cam = rankSearch(LIVE, 'PK-940HA', { type: 'product', limit: 1, page: 1 }).results[0];
    assert.equal(cam.subtitle, 'Rs 4,050');
    const repair = rankSearch(LIVE, 'Laptop screen replacement', { type: 'service', limit: 1, page: 1 }).results[0];
    assert.equal(repair.subtitle, 'Price on inspection');
    const mobile = rankSearch(LIVE, 'Mobile screen repair', { type: 'service', limit: 1, page: 1 }).results[0];
    assert.equal(mobile.subtitle, 'Rs 2,500');
  });

  it('exposes RANK constants used for ordering', () => {
    assert.ok(RANK.EXACT_TITLE > RANK.TITLE_PREFIX);
    assert.ok(RANK.TITLE_PREFIX > RANK.ALL_WORDS_IN_TITLE);
    assert.ok(RANK.ALL_WORDS_IN_TITLE > RANK.SKU_MODEL);
    assert.ok(RANK.SKU_MODEL > RANK.CATEGORY);
    assert.ok(RANK.CATEGORY > RANK.DESCRIPTION);
    assert.ok(RANK.DESCRIPTION > RANK.TYPO);
  });

  it('popular chip labels are the approved set', () => {
    assert.deepEqual([...POPULAR_SEARCHES], [
      'Laptop repair',
      '65W charger',
      'HP EliteBook',
      'CCTV camera',
      'Earbuds',
      'Gaming chair',
    ]);
    for (const chip of POPULAR_SEARCHES) {
      const { total } = rankSearch(LIVE, chip, { type: 'all', limit: 8, page: 1 });
      assert.ok(total >= 1, `fixture catalog should match chip "${chip}"`);
    }
  });
});
