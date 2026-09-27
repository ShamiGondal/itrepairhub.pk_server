/**
 * Query/catalog normalisation for in-memory product & service search.
 * Pure functions — no I/O.
 */

const PUNCT_RE = /[^\p{L}\p{N}\s]+/gu;
const SPACE_RE = /\s+/g;
const NON_ALNUM_RE = /[^a-z0-9]/g;

/**
 * Lowercase, trim, collapse spaces, strip punctuation.
 * Non-Latin letters are kept (Urdu etc. must not crash).
 */
export function normalizeText(value) {
  if (value == null) return '';
  return String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(PUNCT_RE, ' ')
    .replace(SPACE_RE, ' ')
    .trim();
}

/** Compact alphanumeric form: "840 G5" / "840-g5" / "840g5" → "840g5" */
export function compactAlphanumeric(value) {
  return normalizeText(value).replace(NON_ALNUM_RE, '');
}

export function tokenize(value) {
  const normalised = normalizeText(value);
  return normalised ? normalised.split(' ') : [];
}

/**
 * Damerau–Levenshtein (insert, delete, substitute, transpose).
 * Returns a large number quickly when length delta exceeds `max`.
 */
export function damerauLevenshtein(a, b, max = 2) {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > max) return max + 1;
  if (a === b) return 0;
  if (al === 0) return bl;
  if (bl === 0) return al;

  const inf = al + bl;
  const da = Object.create(null);
  const score = Array.from({ length: al + 2 }, () => new Array(bl + 2).fill(0));
  score[0][0] = inf;
  for (let i = 0; i <= al; i += 1) {
    score[i + 1][1] = i;
    score[i + 1][0] = inf;
  }
  for (let j = 0; j <= bl; j += 1) {
    score[1][j + 1] = j;
    score[0][j + 1] = inf;
  }
  for (let i = 1; i <= al; i += 1) {
    let db = 0;
    for (let j = 1; j <= bl; j += 1) {
      const i1 = da[b[j - 1]] || 0;
      const j1 = db;
      let cost = 1;
      if (a[i - 1] === b[j - 1]) {
        cost = 0;
        db = j;
      }
      score[i + 1][j + 1] = Math.min(
        score[i][j] + cost,
        score[i + 1][j] + 1,
        score[i][j + 1] + 1,
        score[i1][j1] + (i - i1 - 1) + 1 + (j - j1 - 1)
      );
    }
    da[a[i - 1]] = i;
  }
  return score[al + 1][bl + 1];
}

export function typoThreshold(word) {
  const len = word.length;
  if (len < 4) return 0;
  if (len <= 7) return 1;
  return 2;
}

export function formatRs(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return `Rs ${rounded.toLocaleString('en-US')}`;
}

export function productFinalPrice(price, discountPercentage) {
  const original = Number(price) || 0;
  const discount = Number(discountPercentage) || 0;
  if (discount > 0) {
    return original * (1 - discount / 100);
  }
  return original;
}

export function productSubtitle(price, discountPercentage) {
  return formatRs(productFinalPrice(price, discountPercentage));
}

export function serviceSubtitle(priceType, price) {
  const value = price == null ? 0 : Number(price);
  if (priceType === 'variable') {
    if (!value) return 'Price on inspection';
    return `From ${formatRs(value)}`;
  }
  if (!value) return 'Price on inspection';
  return formatRs(value);
}

export const POPULAR_SEARCHES = [
  'Laptop repair',
  '65W charger',
  'HP EliteBook',
  'CCTV camera',
  'Earbuds',
  'Gaming chair',
];
