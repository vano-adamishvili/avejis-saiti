// საწყისი პროექტების ატვირთვა seed/ საქაღალდიდან, ადმინის API-ს გავლით.
// გამოყენება: node scripts/seed.mjs --url http://localhost:8787
// მომხმარებელი/პაროლი: .env (ADMIN_USERNAME, ADMIN_PASSWORD)
// პროექტები მოინიშნება როგორც „საწყისი“ და ადმინიდან ერთი ღილაკით იშლება.
import { readFileSync, existsSync } from 'node:fs';

function loadEnv() {
  if (!existsSync('.env')) return {};
  const out = {};
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
const env = { ...loadEnv(), ...process.env };
const i = process.argv.indexOf('--url');
const base = (i > -1 ? process.argv[i + 1] : env.SITE_URL || 'http://localhost:8787').replace(/\/$/, '');
const origin = new URL(base).origin;
let cookie = '';

async function call(method, path, body, isForm = false) {
  const headers = { 'x-admin': '1', origin, cookie };
  if (body && !isForm) headers['content-type'] = 'application/json';
  const r = await fetch(base + '/api' + path, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${data.error || r.status}`);
  return data;
}

await call('POST', '/login', { username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD });
const { categories } = await call('GET', '/categories');
const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c.id]));
const projects = JSON.parse(readFileSync('seed/projects.json', 'utf8'));
const { projects: existing } = await call('GET', '/projects');
const have = new Set(existing.map((p) => p.title));

for (const p of [...projects].reverse()) {
  if (have.has(p.title)) { console.log('უკვე არსებობს:', p.title); continue; }
  const { project } = await call('POST', '/projects', { title: p.title, category_id: bySlug[p.category], is_sample: true });
  for (const n of p.photos) {
    const f = String(n).padStart(3, '0');
    const fd = new FormData();
    fd.append('lg', new Blob([readFileSync(`public/seed/${f}-lg.jpg`)], { type: 'image/jpeg' }), 'lg.jpg');
    fd.append('md', new Blob([readFileSync(`public/seed/${f}-md.jpg`)], { type: 'image/jpeg' }), 'md.jpg');
    fd.append('sm', new Blob([readFileSync(`public/seed/${f}-sm.jpg`)], { type: 'image/jpeg' }), 'sm.jpg');
    const dims = JSON.parse(readFileSync('seed/dimensions.json', 'utf8'))[f] || [0, 0];
    fd.append('width', dims[0]); fd.append('height', dims[1]);
    await call('POST', `/projects/${project.id}/photos`, fd, true);
  }
  await call('POST', `/projects/${project.id}/publish`, {});
  console.log('✓', p.title, `(${p.photos.length} ფოტო)`);
}
// შერჩეული პროექტები მთავარ გვერდზე
const { projects: all } = await call('GET', '/projects');
const feat = projects.filter((p) => p.featured).sort((a, b) => a.featured - b.featured)
  .map((p) => all.find((x) => x.title === p.title)?.id).filter(Boolean);
if (feat.length && !all.some((x) => x.featured && !x.is_sample)) await call('PUT', '/featured', { ids: feat });
console.log('\nმზადაა:', base);
