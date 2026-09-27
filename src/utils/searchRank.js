/**
 * Pure in-memory ranking over a prepared search index.
 * No database access — unit-testable with fixture catalogs.
 */

import {
  compactAlphanumeric,
  damerauLevenshtein,
  normalizeText,
  tokenize,
  typoThreshold,
  productSubtitle,
  serviceSubtitle,
  productFinalPrice,
} from './searchNormalize.js';

export const RANK = {
  EXACT_TITLE: 700,
  TITLE_PREFIX: 600,
  ALL_WORDS_IN_TITLE: 500,
  SKU_MODEL: 400,
  CATEGORY: 300,
  DESCRIPTION: 200,
  TYPO: 100,
};

const TYPO_MIN_HITS = 3;

function tokenPrefixMatch(tokens, word) {
  if (!word) return false;
  for (const token of tokens) {
    if (token.startsWith(word)) return true;
  }
  return false;
}

function compactMatch(compactHay, word, compactQuery) {
  if (!compactHay) return false;
  const compactWord = compactAlphanumeric(word);
  if (compactWord && compactHay.includes(compactWord)) return true;
  if (compactQuery && compactQuery.length >= 3 && compactHay.includes(compactQuery)) return true;
  return false;
}

function wordMatchesField(item, word, compactQuery) {
  if (tokenPrefixMatch(item.titleTokens, word) || compactMatch(item.titleCompact, word, compactQuery)) {
    return 'title';
  }
  if (tokenPrefixMatch(item.skuTokens, word) || compactMatch(item.skuCompact, word, compactQuery)) {
    return 'sku';
  }
  if (tokenPrefixMatch(item.categoryTokens, word) || compactMatch(item.categoryCompact, word, compactQuery)) {
    return 'category';
  }
  if (item.descriptionNorm && item.descriptionNorm.includes(word)) {
    return 'description';
  }
  if (compactQuery && compactQuery.length >= 3 && (
    item.titleCompact.includes(compactQuery) || item.skuCompact.includes(compactQuery)
  )) {
    return 'sku';
  }
  return null;
}

function bestTypo(word, vocab) {
  const threshold = typoThreshold(word);
  if (threshold === 0) return null;
  let best = null;
  let bestDist = threshold + 1;
  for (const token of vocab) {
    if (Math.abs(token.length - word.length) > threshold) continue;
    const dist = damerauLevenshtein(word, token, threshold);
    if (dist > 0 && dist <= threshold && dist < bestDist) {
      best = token;
      bestDist = dist;
      if (dist === 1) break;
    }
  }
  return best;
}

function classifyRank(item, words, compactQuery, usedTypo) {
  const titleNorm = item.titleNorm;
  const queryNorm = words.join(' ');
  if (titleNorm === queryNorm) return RANK.EXACT_TITLE;
  if (titleNorm.startsWith(queryNorm)) return RANK.TITLE_PREFIX;

  const allInTitle = words.every(
    (word) => tokenPrefixMatch(item.titleTokens, word) || compactMatch(item.titleCompact, word, compactQuery)
  );
  if (allInTitle) return RANK.ALL_WORDS_IN_TITLE;

  const fields = words.map((word) => wordMatchesField(item, word, compactQuery));
  if (fields.some((f) => f === 'sku')) return RANK.SKU_MODEL;
  if (fields.some((f) => f === 'category')) return RANK.CATEGORY;
  if (fields.some((f) => f === 'description')) return RANK.DESCRIPTION;
  if (usedTypo) return RANK.TYPO;
  return RANK.DESCRIPTION;
}

function toResult(item) {
  const subtitle = item.type === 'product'
    ? productSubtitle(item.price, item.discount_percentage)
    : serviceSubtitle(item.price_type, item.price);

  const result = {
    id: String(item.id),
    type: item.type,
    title: item.title,
    subtitle,
    category: item.category || '',
    tag: item.tag || item.category || (item.type === 'service' ? 'Repair' : 'Product'),
    url: item.url,
    image: item.image || null,
    slug: item.slug,
    price: item.type === 'product'
      ? productFinalPrice(item.price, item.discount_percentage)
      : (Number(item.price) || 0),
    discount_percentage: Number(item.discount_percentage) || 0,
  };
  if (item.type === 'product') {
    result.inStock = Number(item.stock_quantity) > 0;
    result.stock_quantity = Number(item.stock_quantity) || 0;
    result.condition = item.condition || 'new';
    result.sku = item.sku || '';
  } else {
    result.price_type = item.price_type || 'variable';
  }
  return result;
}

function compareHits(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  const aStock = a.item.type === 'product' && Number(a.item.stock_quantity) > 0 ? 1 : 0;
  const bStock = b.item.type === 'product' && Number(b.item.stock_quantity) > 0 ? 1 : 0;
  if (a.item.type === 'product' && b.item.type === 'product' && bStock !== aStock) {
    return bStock - aStock;
  }
  const aReviews = Number(a.item.review_count) || 0;
  const bReviews = Number(b.item.review_count) || 0;
  if (bReviews !== aReviews) return bReviews - aReviews;
  if (a.item.type === 'product' && b.item.type === 'product') {
    const aCreated = a.item.created_at ? new Date(a.item.created_at).getTime() : 0;
    const bCreated = b.item.created_at ? new Date(b.item.created_at).getTime() : 0;
    if (bCreated !== aCreated) return bCreated - aCreated;
  }
  if (a.item.type === 'service' && b.item.type === 'service') {
    return Number(b.item.id) - Number(a.item.id);
  }
  if (a.item.type !== b.item.type) return a.item.type === 'product' ? -1 : 1;
  return Number(b.item.id) - Number(a.item.id);
}

function collectHits(items, words, compactQuery, usedTypo) {
  const hits = [];
  for (const item of items) {
    const ok = words.every((word) => wordMatchesField(item, word, compactQuery));
    if (!ok) continue;
    const rank = classifyRank(item, words, compactQuery, usedTypo);
    const inStockBoost = item.type === 'product' && Number(item.stock_quantity) > 0 ? 10 : 0;
    hits.push({ item, score: rank + inStockBoost, usedTypo });
  }
  return hits;
}

/**
 * @param {{ items: object[], vocab: string[] }} index
 * @param {string} rawQuery
 * @param {{ type?: string, limit?: number, page?: number }} options
 */
export function rankSearch(index, rawQuery, options = {}) {
  const query = normalizeText(rawQuery);
  if (!query) {
    return { query: '', total: 0, results: [] };
  }

  const type = options.type && options.type !== 'all' ? options.type : 'all';
  const limit = options.limit;
  const page = options.page || 1;

  let items = index.items || [];
  if (type === 'product' || type === 'service') {
    items = items.filter((item) => item.type === type);
  }

  const words = tokenize(query);
  const compactQuery = compactAlphanumeric(query);
  let hits = collectHits(items, words, compactQuery, false);

  if (hits.length < TYPO_MIN_HITS) {
    const vocab = index.vocab || [];
    const corrected = words.map((word) => {
      if (wordMatchesAcross(items, word, compactQuery)) return word;
      return bestTypo(word, vocab) || word;
    });
    const changed = corrected.some((word, i) => word !== words[i]);
    if (changed) {
      const typoCompact = compactAlphanumeric(corrected.join(' '));
      const typoHits = collectHits(items, corrected, typoCompact, true);
      const seen = new Set(hits.map((h) => `${h.item.type}:${h.item.id}`));
      for (const hit of typoHits) {
        const key = `${hit.item.type}:${hit.item.id}`;
        if (!seen.has(key)) hits.push(hit);
      }
    }
  }

  hits.sort(compareHits);
  const total = hits.length;
  const start = Math.max(0, (page - 1) * limit);
  const slice = hits.slice(start, start + limit).map((h) => toResult(h.item));

  return { query: String(rawQuery).trim(), total, results: slice };
}

function wordMatchesAcross(items, word, compactQuery) {
  for (const item of items) {
    if (wordMatchesField(item, word, compactQuery)) return true;
  }
  return false;
}

export function prepareItem(raw) {
  const title = raw.title || raw.name || '';
  const sku = raw.sku || '';
  const category = raw.category || raw.category_name || '';
  const description = raw.short_description || '';
  return {
    ...raw,
    title,
    sku,
    category,
    titleNorm: normalizeText(title),
    titleTokens: tokenize(title),
    titleCompact: compactAlphanumeric(title),
    skuTokens: tokenize(sku),
    skuCompact: compactAlphanumeric(sku),
    categoryTokens: tokenize(category),
    categoryCompact: compactAlphanumeric(category),
    descriptionNorm: normalizeText(description),
    tag: raw.type === 'service'
      ? 'Repair'
      : (category.split(/[\/&]/)[0].trim().split(/\s+/).slice(0, 2).join(' ') || 'Product'),
  };
}

export function buildVocab(items) {
  const set = new Set();
  for (const item of items) {
    for (const token of item.titleTokens) if (token.length >= 4) set.add(token);
    for (const token of item.skuTokens) if (token.length >= 4) set.add(token);
    for (const token of item.categoryTokens) if (token.length >= 4) set.add(token);
  }
  return [...set];
}
