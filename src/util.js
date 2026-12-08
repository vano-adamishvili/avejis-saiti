// საერთო დამხმარე ფუნქციები

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export function jsonError(message, status = 400) {
  return json({ error: message }, status);
}

// ქართული ასოების ლათინური ტრანსლიტერაცია მისამართებისთვის (mukis-samzareulo)
const KA = {
  'ა': 'a', 'ბ': 'b', 'გ': 'g', 'დ': 'd', 'ე': 'e', 'ვ': 'v', 'ზ': 'z', 'თ': 't', 'ი': 'i',
  'კ': 'k', 'ლ': 'l', 'მ': 'm', 'ნ': 'n', 'ო': 'o', 'პ': 'p', 'ჟ': 'zh', 'რ': 'r', 'ს': 's',
  'ტ': 't', 'უ': 'u', 'ფ': 'p', 'ქ': 'k', 'ღ': 'gh', 'ყ': 'k', 'შ': 'sh', 'ჩ': 'ch', 'ც': 'ts',
  'ძ': 'dz', 'წ': 'ts', 'ჭ': 'ch', 'ხ': 'kh', 'ჯ': 'j', 'ჰ': 'h',
};

export function slugify(text) {
  const s = String(text || '')
    .toLowerCase()
    .split('')
    .map((ch) => KA[ch] ?? ch)
    .join('')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/g, '');
  return s || 'proeqti';
}

export function isValidSlug(s) {
  return typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 80;
}

export function digitsOnly(s) {
  return String(s || '').replace(/[^0-9]/g, '');
}

export function telHref(phone) {
  const p = String(phone || '').replace(/[^0-9+]/g, '');
  return p ? 'tel:' + p : '';
}

export function safeUrl(u) {
  try {
    const url = new URL(String(u || ''));
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString();
  } catch {}
  return '';
}

export function imgUrl(key) {
  return key ? '/img/' + key : '';
}

export function truncate(s, n) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

// საჯარო მისამართი ერთი ადგილიდან (wrangler.jsonc → vars.PUBLIC_ORIGIN); თუ არ არის მითითებული — მოთხოვნის მისამართი
export function origin(env, url) {
  const o = String(env.PUBLIC_ORIGIN || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^/]+$/.test(o) ? o : url.origin;
}
