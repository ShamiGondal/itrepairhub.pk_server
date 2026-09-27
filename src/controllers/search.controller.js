import { getSearchIndex } from '../utils/searchIndex.js';
import { rankSearch } from '../utils/searchRank.js';
import { normalizeText } from '../utils/searchNormalize.js';

const MAX_Q = 100;
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 50;

export async function searchCatalog(req, res) {
  try {
    const raw = typeof req.query.q === 'string' ? req.query.q : '';
    if (raw.length > MAX_Q) {
      return res.status(200).json({
        success: true,
        query: raw.slice(0, MAX_Q),
        total: 0,
        results: [],
      });
    }

    const trimmed = raw.trim();
    if (!trimmed || !normalizeText(trimmed)) {
      return res.status(200).json({
        success: true,
        query: trimmed,
        total: 0,
        results: [],
      });
    }

    let type = typeof req.query.type === 'string' ? req.query.type.toLowerCase() : 'all';
    if (!['all', 'product', 'service'].includes(type)) {
      type = 'all';
    }

    let limit = parseInt(req.query.limit, 10);
    if (!Number.isFinite(limit) || limit < 1) limit = DEFAULT_LIMIT;
    if (limit > MAX_LIMIT) limit = MAX_LIMIT;

    let page = parseInt(req.query.page, 10);
    if (!Number.isFinite(page) || page < 1) page = 1;

    const index = await getSearchIndex();
    const { query, total, results } = rankSearch(index, trimmed, { type, limit, page });

    return res.status(200).json({
      success: true,
      query,
      total,
      results,
    });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({
      success: false,
      message: 'Search failed',
    });
  }
}
