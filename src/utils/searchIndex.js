/**
 * In-memory search catalog. Rebuilt on boot, on a 60s TTL, and after
 * product/service mutations. Failures keep the last good index.
 */

import { getDb } from '../config/db.config.js';
import { buildVocab, prepareItem } from './searchRank.js';

const TTL_MS = 60 * 1000;

let catalog = {
  items: [],
  vocab: [],
  builtAt: 0,
};
let inflight = null;

function mapProduct(row) {
  return prepareItem({
    id: row.id,
    type: 'product',
    title: row.name,
    sku: row.sku || '',
    short_description: row.short_description || '',
    category: row.category_name || '',
    category_slug: row.category_slug || '',
    slug: row.slug,
    url: `/products/${row.slug}`,
    price: row.price,
    discount_percentage: row.discount_percentage,
    stock_quantity: row.stock_quantity,
    review_count: row.review_count,
    created_at: row.created_at,
    image: row.image_url || null,
    condition: row.condition || 'new',
  });
}

function mapService(row) {
  return prepareItem({
    id: row.id,
    type: 'service',
    title: row.name,
    sku: '',
    short_description: row.short_description || '',
    category: row.category_name || '',
    category_slug: row.category_slug || '',
    slug: row.slug,
    url: `/services/${row.slug}`,
    price: row.price,
    price_type: row.price_type,
    review_count: row.review_count,
    created_at: null,
    image: row.image_url || null,
  });
}

async function loadFromDb() {
  const db = getDb();

  const [productRows] = await db.query(
    `SELECT
        p.id,
        p.name,
        p.sku,
        p.short_description,
        p.slug,
        p.price,
        p.discount_percentage,
        p.stock_quantity,
        p.review_count,
        p.created_at,
        p.\`condition\`,
        pc.name AS category_name,
        pc.slug AS category_slug,
        img.image_url
      FROM products p
      LEFT JOIN product_categories pc ON p.category_id = pc.id
      LEFT JOIN (
        SELECT product_id, MIN(image_url) AS image_url
        FROM product_images
        WHERE display_order = 0
        GROUP BY product_id
      ) img ON img.product_id = p.id
      WHERE p.is_active = 1`
  );

  const [serviceRows] = await db.query(
    `SELECT
        s.id,
        s.name,
        s.short_description,
        s.slug,
        s.price,
        s.price_type,
        s.review_count,
        sc.name AS category_name,
        sc.slug AS category_slug,
        img.image_url
      FROM services s
      LEFT JOIN service_categories sc ON s.category_id = sc.id
      LEFT JOIN (
        SELECT service_id, MIN(image_url) AS image_url
        FROM service_images
        WHERE display_order = 0
        GROUP BY service_id
      ) img ON img.service_id = s.id
      WHERE s.is_active = 1`
  );

  const items = [
    ...productRows.map(mapProduct),
    ...serviceRows.map(mapService),
  ];

  return {
    items,
    vocab: buildVocab(items),
    builtAt: Date.now(),
  };
}

export function rebuildSearchIndex() {
  if (inflight) return inflight;
  inflight = loadFromDb()
    .then((next) => {
      catalog = next;
      inflight = null;
      return next;
    })
    .catch((err) => {
      console.error('rebuildSearchIndex failed; keeping last good index', err);
      inflight = null;
      return catalog;
    });
  return inflight;
}

export async function getSearchIndex() {
  const stale = Date.now() - catalog.builtAt > TTL_MS;
  const empty = catalog.items.length === 0 && catalog.builtAt === 0;
  if (stale || empty) {
    await rebuildSearchIndex();
  }
  return catalog;
}

export function getSearchIndexSnapshot() {
  return catalog;
}
