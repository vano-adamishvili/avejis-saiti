// ადმინის API. ყველა მარშრუტი (გარდა შესვლისა) სერვერზე ამოწმებს სესიას.
import { getAdmin, login, logout, hashPassword, verifyPassword } from './auth.js';
import { putObject, deleteObjects, objectExists } from './storage.js';
import { json, jsonError, slugify, isValidSlug } from './util.js';
import { getSettings, getCategories, listAllForAdmin, getProjectById, getPhotos } from './data.js';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const SETTINGS_TEXT_KEYS = [
  'business_name', 'home_title', 'hero_kicker', 'hero_title', 'hero_lead', 'hero_text', 'facebook_url', 'phone', 'phone2', 'whatsapp', 'messenger_url',
  'instagram_url', 'service_area', 'work_hours', 'cta_title', 'cta_text', 'hero_position', 'hero_position_mobile',
];
const SETTINGS_IMAGE_KEYS = ['logo_key', 'hero_image_key', 'hero_image_mobile_key'];
const PROJECT_TEXT_FIELDS = ['title', 'description', 'meta_description', 'material', 'color', 'dimensions', 'details'];

export async function handleApi(request, env, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;

  // CSRF-ისგან დაცვა: ცვლილების მოთხოვნები მხოლოდ იმავე საიტიდან, სპეციალური სათაურით
  if (method !== 'GET') {
    if (request.headers.get('x-admin') !== '1') return jsonError('აკრძალულია', 403);
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return jsonError('აკრძალულია', 403);
  }

  if (path === '/login' && method === 'POST') {
    const body = await readJson(request);
    const r = await login(request, env, body.username, body.password);
    if (r.error) return jsonError(r.error, r.status);
    return json({ ok: true }, 200, { 'set-cookie': r.cookie });
  }

  const admin = await getAdmin(request, env);
  if (!admin) return jsonError('საჭიროა შესვლა', 401);

  if (path === '/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': await logout(request, env) });
  }
  if (path === '/me') return json({ username: admin.username });
  if (path === '/password' && method === 'POST') return changePassword(request, env, admin);

  let m;
  // ---------- პროექტები ----------
  if (path === '/projects' && method === 'GET') return json({ projects: await listAllForAdmin(env) });
  if (path === '/projects' && method === 'POST') return createProject(request, env);
  if ((m = path.match(/^\/projects\/(\d+)$/))) {
    const id = Number(m[1]);
    if (method === 'GET') return getProjectFull(env, id);
    if (method === 'PUT') return updateProject(request, env, id);
    if (method === 'DELETE') return deleteProject(env, id);
  }
  if ((m = path.match(/^\/projects\/(\d+)\/(publish|unpublish)$/)) && method === 'POST') {
    return setStatus(env, Number(m[1]), m[2] === 'publish' ? 'published' : 'draft');
  }
  if ((m = path.match(/^\/projects\/(\d+)\/photos$/)) && method === 'POST') return addPhoto(request, env, Number(m[1]));
  if ((m = path.match(/^\/projects\/(\d+)\/photos\/order$/)) && method === 'PUT') return reorderPhotos(request, env, Number(m[1]));
  if ((m = path.match(/^\/projects\/(\d+)\/cover$/)) && method === 'PUT') return setCover(request, env, Number(m[1]));
  if ((m = path.match(/^\/photos\/(\d+)$/))) {
    if (method === 'DELETE') return deletePhoto(env, Number(m[1]));
    if (method === 'PUT') return replacePhoto(request, env, Number(m[1]));
  }
  if (path === '/featured' && method === 'PUT') return setFeatured(request, env);
  if (path === '/samples' && method === 'DELETE') return deleteSamples(env);

  // ---------- კატეგორიები ----------
  if (path === '/categories' && method === 'GET') return json({ categories: await getCategories(env) });
  if (path === '/categories' && method === 'POST') return createCategory(request, env);
  if (path === '/categories/order' && method === 'PUT') return reorderCategories(request, env);
  if ((m = path.match(/^\/categories\/(\d+)$/))) {
    if (method === 'PUT') return updateCategory(request, env, Number(m[1]));
    if (method === 'DELETE') return deleteCategory(env, Number(m[1]));
  }
  if ((m = path.match(/^\/categories\/(\d+)\/image$/))) {
    if (method === 'POST') return setCategoryImage(request, env, Number(m[1]));
    if (method === 'DELETE') return clearCategoryImage(env, Number(m[1]));
  }

  // ---------- პარამეტრები ----------
  if (path === '/settings' && method === 'GET') return json({ settings: await getSettings(env) });
  if (path === '/settings' && method === 'PUT') return updateSettings(request, env);
  if ((m = path.match(/^\/settings\/image\/(logo_key|hero_image_key|hero_image_mobile_key)$/))) {
    if (method === 'POST') return setSettingImage(request, env, m[1]);
    if (method === 'DELETE') return clearSettingImage(env, m[1]);
  }

  return jsonError('ვერ მოიძებნა', 404);
}

async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}

function cleanText(v, max = 5000) {
  return String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

// ---------- ფოტოები R2-ში ----------

function sniffImage(bytes) {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: 'image/png', ext: 'png' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { type: 'image/webp', ext: 'webp' };
  return null;
}

async function storeImage(env, file, prefix) {
  if (!file || typeof file === 'string') throw new Error('ფაილი არ მოვიდა');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('ფაილი ძალიან დიდია (მაქს. 12 მბ)');
  const bytes = await file.arrayBuffer();
  const kind = sniffImage(bytes);
  if (!kind) throw new Error('ფაილი ფოტო არ არის (საჭიროა JPG, PNG ან WEBP)');
  const key = `${prefix}/${crypto.randomUUID()}.${kind.ext}`;
  await putObject(env, key, bytes, kind.type);
  // გადამოწმება: ფაილი საცავიდან რეალურად იკითხება
  if (!(await objectExists(env, key))) throw new Error('ფოტო შეინახა, მაგრამ საცავიდან ვერ წავიკითხე. სცადეთ თავიდან.');
  return key;
}

async function deleteKeys(env, keys) {
  await deleteObjects(env, keys);
}

// ატვირთვის ფორმა: lg (დიდი ვერსია), sm (შემცირებული ბადისთვის), width, height
async function readPhotoForm(request) {
  let form;
  try { form = await request.formData(); } catch { throw new Error('ატვირთვის მონაცემები ვერ წავიკითხე'); }
  const lg = form.get('lg');
  const md = form.get('md') || null;
  const sm = form.get('sm') || lg;
  const xs = form.get('xs') || null;
  return { lg, md, sm, xs, width: Number(form.get('width')) || 0, height: Number(form.get('height')) || 0 };
}

// ---------- პროექტები ----------

async function uniqueSlug(env, base, excludeId = 0) {
  let slug = base;
  for (let i = 2; i < 200; i++) {
    const a = await env.DB.prepare('SELECT id FROM projects WHERE slug = ? AND id != ?').bind(slug, excludeId).first();
    const b = await env.DB.prepare('SELECT project_id FROM slug_redirects WHERE old_slug = ? AND project_id != ?').bind(slug, excludeId).first();
    if (!a && !b) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

async function createProject(request, env) {
  const body = await readJson(request);
  const title = cleanText(body.title, 200);
  if (!title) return jsonError('სათაური სავალდებულოა');
  const slug = await uniqueSlug(env, isValidSlug(body.slug) ? body.slug : slugify(title));
  const categoryId = body.category_id ? Number(body.category_id) : null;
  const r = await env.DB.prepare(`INSERT INTO projects (slug, title, category_id, description, material, color, dimensions, details, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
    slug, title, categoryId, cleanText(body.description), cleanText(body.material, 300), cleanText(body.color, 300),
    cleanText(body.dimensions, 300), cleanText(body.details), body.is_sample ? 1 : 0
  ).run();
  if (body.featured) await updateFeaturedFlag(env, r.meta.last_row_id);
  return getProjectFull(env, r.meta.last_row_id, 201);
}

async function updateFeaturedFlag(env, id) {
  const mx = await env.DB.prepare('SELECT COALESCE(MAX(featured_sort), 0) AS m FROM projects WHERE featured = 1').first();
  await env.DB.prepare('UPDATE projects SET featured = 1, featured_sort = ? WHERE id = ?').bind(mx.m + 1, id).run();
}

async function getProjectFull(env, id, status = 200) {
  const project = await getProjectById(env, id);
  if (!project) return jsonError('პროექტი ვერ მოიძებნა', 404);
  const photos = await getPhotos(env, id);
  const { results: redirects } = await env.DB.prepare('SELECT old_slug FROM slug_redirects WHERE project_id = ?').bind(id).all();
  return json({ project, photos, old_slugs: redirects.map((r) => r.old_slug) }, status);
}

async function updateProject(request, env, id) {
  const project = await getProjectById(env, id);
  if (!project) return jsonError('პროექტი ვერ მოიძებნა', 404);
  const body = await readJson(request);
  const sets = [];
  const args = [];
  for (const f of PROJECT_TEXT_FIELDS) {
    if (f in body) {
      const v = cleanText(body[f], f === 'title' ? 200 : f === 'meta_description' ? 300 : 5000);
      if (f === 'title' && !v) return jsonError('სათაური სავალდებულოა');
      sets.push(`${f} = ?`); args.push(v);
    }
  }
  if ('cover_focus' in body) {
    const f = String(body.cover_focus || '');
    if (f && !/^\d{1,3}% \d{1,3}%$/.test(f)) return jsonError('ფოკუსის ფორმატი არასწორია');
    sets.push('cover_focus = ?'); args.push(f || null);
  }
  if ('detail_photo_id' in body) {
    const did = body.detail_photo_id ? Number(body.detail_photo_id) : null;
    if (did) {
      const ok = await env.DB.prepare('SELECT id FROM photos WHERE id = ? AND project_id = ?').bind(did, id).first();
      if (!ok) return jsonError('ფოტო ამ პროექტს არ ეკუთვნის');
    }
    sets.push('detail_photo_id = ?'); args.push(did);
  }
  // ფოტოების აღწერები (alt): { photoId: 'ტექსტი' } — მხოლოდ ამ პროექტის ფოტოებისთვის
  const altStmts = [];
  if (body.photo_alts && typeof body.photo_alts === 'object') {
    for (const [pid, txt] of Object.entries(body.photo_alts).slice(0, 200)) {
      altStmts.push(env.DB.prepare('UPDATE photos SET alt = ? WHERE id = ? AND project_id = ?').bind(cleanText(txt, 200), Number(pid), id));
    }
  }
  if ('category_id' in body) { sets.push('category_id = ?'); args.push(body.category_id ? Number(body.category_id) : null); }
  if ('featured' in body) {
    sets.push('featured = ?'); args.push(body.featured ? 1 : 0);
    if (body.featured && !project.featured) {
      const mx = await env.DB.prepare('SELECT COALESCE(MAX(featured_sort), 0) AS m FROM projects WHERE featured = 1').first();
      sets.push('featured_sort = ?'); args.push(mx.m + 1);
    }
  }
  const stmts = [];
  // მისამართის შეცვლა: ძველი ბმული ინახება და ახალზე გადამისამართდება
  if ('slug' in body && body.slug !== project.slug) {
    if (!isValidSlug(body.slug)) return jsonError('მისამართში გამოიყენეთ მხოლოდ ლათინური პატარა ასოები, ციფრები და ტირე');
    const taken = await env.DB.prepare('SELECT id FROM projects WHERE slug = ? AND id != ?').bind(body.slug, id).first();
    const takenR = await env.DB.prepare('SELECT project_id FROM slug_redirects WHERE old_slug = ? AND project_id != ?').bind(body.slug, id).first();
    if (taken || takenR) return jsonError('ეს მისამართი უკვე დაკავებულია');
    sets.push('slug = ?'); args.push(body.slug);
    stmts.push(env.DB.prepare('DELETE FROM slug_redirects WHERE old_slug = ?').bind(body.slug));
    if (project.status === 'published' || project.published_at) {
      stmts.push(env.DB.prepare('INSERT OR REPLACE INTO slug_redirects (old_slug, project_id) VALUES (?, ?)').bind(project.slug, id));
    }
  }
  if (sets.length || altStmts.length) {
    sets.push("updated_at = datetime('now')");
    stmts.unshift(env.DB.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id));
    await env.DB.batch(stmts.concat(altStmts));
  }
  return getProjectFull(env, id);
}

async function setStatus(env, id, status) {
  const project = await getProjectById(env, id);
  if (!project) return jsonError('პროექტი ვერ მოიძებნა', 404);
  if (status === 'published') {
    const photos = await getPhotos(env, id);
    if (!photos.length) return jsonError('გამოსაქვეყნებლად საჭიროა მინიმუმ ერთი ფოტო');
    // ყდა და გალერეა რეალურად ხელმისაწვდომი უნდა იყოს
    const missing = [];
    for (const ph of photos) {
      for (const k of [ph.key_sm, ph.key_md, ph.key_lg].filter(Boolean)) {
        if (!(await objectExists(env, k))) { missing.push(ph.sort); break; }
      }
    }
    if (missing.length) return jsonError(`ფოტო ${missing.join(', ')} საცავში ვერ მოიძებნა. ჩაანაცვლეთ ან წაშალეთ და სცადეთ თავიდან.`);
  }
  await env.DB.prepare(`UPDATE projects SET status = ?, updated_at = datetime('now'),
    published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, datetime('now')) ELSE published_at END WHERE id = ?`)
    .bind(status, status, id).run();
  return getProjectFull(env, id);
}

async function deleteProject(env, id) {
  const photos = await getPhotos(env, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM photos WHERE project_id = ?').bind(id),
    env.DB.prepare('DELETE FROM slug_redirects WHERE project_id = ?').bind(id),
    env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(id),
  ]);
  await deleteKeys(env, photos.flatMap((p) => [p.key_lg, p.key_md, p.key_sm, p.key_xs]).filter((k) => k && !k.startsWith('seed/')));
  return json({ ok: true });
}

async function deleteSamples(env) {
  const { results } = await env.DB.prepare('SELECT id FROM projects WHERE is_sample = 1').all();
  for (const r of results) await deleteProject(env, r.id);
  return json({ ok: true, deleted: results.length });
}

async function addPhoto(request, env, projectId) {
  const project = await getProjectById(env, projectId);
  if (!project) return jsonError('პროექტი ვერ მოიძებნა', 404);
  let keys = [];
  try {
    const f = await readPhotoForm(request);
    const keyLg = await storeImage(env, f.lg, `p${projectId}`);
    keys.push(keyLg);
    const keyMd = f.md ? await storeImage(env, f.md, `p${projectId}`) : null;
    keys.push(keyMd);
    const keySm = f.sm === f.lg ? keyLg : await storeImage(env, f.sm, `p${projectId}`);
    keys.push(keySm);
    const keyXs = f.xs ? await storeImage(env, f.xs, `p${projectId}`) : null;
    keys.push(keyXs);
    const mx = await env.DB.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM photos WHERE project_id = ?').bind(projectId).first();
    const r = await env.DB.prepare('INSERT INTO photos (project_id, key_lg, key_md, key_sm, key_xs, width, height, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(projectId, keyLg, keyMd, keySm, keyXs, f.width, f.height, mx.m + 1).run();
    const photoId = r.meta.last_row_id;
    await env.DB.prepare(`UPDATE projects SET cover_photo_id = COALESCE(cover_photo_id, ?), updated_at = datetime('now') WHERE id = ?`).bind(photoId, projectId).run();
    return json({ photo: { id: photoId, key_lg: keyLg, key_md: keyMd, key_sm: keySm, key_xs: keyXs, alt: '', width: f.width, height: f.height, sort: mx.m + 1 } }, 201);
  } catch (e) {
    await deleteKeys(env, [...new Set(keys.filter(Boolean))]).catch(() => {});
    return jsonError(e.message || 'ფოტო ვერ აიტვირთა', 400);
  }
}

async function replacePhoto(request, env, photoId) {
  const photo = await env.DB.prepare('SELECT * FROM photos WHERE id = ?').bind(photoId).first();
  if (!photo) return jsonError('ფოტო ვერ მოიძებნა', 404);
  try {
    const f = await readPhotoForm(request);
    const keyLg = await storeImage(env, f.lg, `p${photo.project_id}`);
    const keyMd = f.md ? await storeImage(env, f.md, `p${photo.project_id}`) : null;
    const keySm = f.sm === f.lg ? keyLg : await storeImage(env, f.sm, `p${photo.project_id}`);
    const keyXs = f.xs ? await storeImage(env, f.xs, `p${photo.project_id}`) : null;
    // ახალი გასაღები = ახალი მისამართი, ამიტომ ქეშში ძველი ვერსია აღარ გამოჩნდება
    await env.DB.prepare(`UPDATE photos SET key_lg = ?, key_md = ?, key_sm = ?, key_xs = ?, width = ?, height = ? WHERE id = ?`).bind(keyLg, keyMd, keySm, keyXs, f.width, f.height, photoId).run();
    await env.DB.prepare(`UPDATE projects SET updated_at = datetime('now') WHERE id = ?`).bind(photo.project_id).run();
    await deleteKeys(env, [photo.key_lg, photo.key_md, photo.key_sm, photo.key_xs].filter((k) => k && !k.startsWith('seed/')));
    return json({ photo: { ...photo, key_lg: keyLg, key_md: keyMd, key_sm: keySm, key_xs: keyXs, width: f.width, height: f.height } });
  } catch (e) {
    return jsonError(e.message || 'ფოტო ვერ ჩანაცვლდა', 400);
  }
}

async function deletePhoto(env, photoId) {
  const photo = await env.DB.prepare('SELECT * FROM photos WHERE id = ?').bind(photoId).first();
  if (!photo) return jsonError('ფოტო ვერ მოიძებნა', 404);
  await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(photoId).run();
  // თუ ყდა წაიშალა, ყდა ხდება შემდეგი ფოტო
  await env.DB.prepare(`UPDATE projects SET cover_photo_id = (SELECT id FROM photos WHERE project_id = ? ORDER BY sort, id LIMIT 1), updated_at = datetime('now')
    WHERE id = ? AND (cover_photo_id = ? OR cover_photo_id IS NULL)`).bind(photo.project_id, photo.project_id, photoId).run();
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE project_id = ?').bind(photo.project_id).first();
  if (!left.n) await env.DB.prepare(`UPDATE projects SET status = 'draft' WHERE id = ?`).bind(photo.project_id).run();
  await deleteKeys(env, [photo.key_lg, photo.key_md, photo.key_sm, photo.key_xs].filter((k) => k && !k.startsWith('seed/')));
  return json({ ok: true, project_unpublished: !left.n });
}

async function reorderPhotos(request, env, projectId) {
  const { ids } = await readJson(request);
  if (!Array.isArray(ids)) return jsonError('არასწორი მონაცემები');
  await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE photos SET sort = ? WHERE id = ? AND project_id = ?').bind(i + 1, Number(id), projectId)));
  await env.DB.prepare(`UPDATE projects SET updated_at = datetime('now') WHERE id = ?`).bind(projectId).run();
  return json({ ok: true });
}

async function setCover(request, env, projectId) {
  const { photo_id } = await readJson(request);
  const ph = await env.DB.prepare('SELECT id FROM photos WHERE id = ? AND project_id = ?').bind(Number(photo_id), projectId).first();
  if (!ph) return jsonError('ფოტო ვერ მოიძებნა', 404);
  await env.DB.prepare(`UPDATE projects SET cover_photo_id = ?, updated_at = datetime('now') WHERE id = ?`).bind(ph.id, projectId).run();
  return json({ ok: true });
}

// შერჩეული პროექტები მთავარ გვერდზე: ids — სასურველი თანმიმდევრობით
async function setFeatured(request, env) {
  const { ids } = await readJson(request);
  if (!Array.isArray(ids)) return jsonError('არასწორი მონაცემები');
  const stmts = [env.DB.prepare('UPDATE projects SET featured = 0')];
  ids.forEach((id, i) => stmts.push(env.DB.prepare('UPDATE projects SET featured = 1, featured_sort = ? WHERE id = ?').bind(i + 1, Number(id))));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

// ---------- კატეგორიები ----------

async function createCategory(request, env) {
  const body = await readJson(request);
  const name = cleanText(body.name, 80);
  if (!name) return jsonError('სახელი სავალდებულოა');
  let base = isValidSlug(body.slug) ? body.slug : slugify(name);
  let slug = base;
  for (let i = 2; await env.DB.prepare('SELECT id FROM categories WHERE slug = ?').bind(slug).first(); i++) slug = `${base}-${i}`;
  const mx = await env.DB.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM categories').first();
  await env.DB.prepare('INSERT INTO categories (slug, name, sort) VALUES (?, ?, ?)').bind(slug, name, mx.m + 1).run();
  return json({ categories: await getCategories(env) }, 201);
}

async function updateCategory(request, env, id) {
  const body = await readJson(request);
  const name = cleanText(body.name, 80);
  if (!name) return jsonError('სახელი სავალდებულოა');
  const sets = ['name = ?'], args = [name];
  if ('title' in body) { sets.push('title = ?'); args.push(cleanText(body.title, 120)); }
  if ('intro' in body) { sets.push('intro = ?'); args.push(cleanText(body.intro, 1000)); }
  await env.DB.prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id).run();
  return json({ categories: await getCategories(env) });
}

async function deleteCategory(env, id) {
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM projects WHERE category_id = ?').bind(id).first();
  if (c.n) return jsonError(`ამ კატეგორიაში ${c.n} პროექტია. ჯერ გადაიტანეთ ისინი სხვა კატეგორიაში.`);
  const cat = await env.DB.prepare('SELECT image_key FROM categories WHERE id = ?').bind(id).first();
  await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  if (cat?.image_key) await deleteKeys(env, [cat.image_key]);
  return json({ categories: await getCategories(env) });
}

async function reorderCategories(request, env) {
  const { ids } = await readJson(request);
  if (!Array.isArray(ids)) return jsonError('არასწორი მონაცემები');
  await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE categories SET sort = ? WHERE id = ?').bind(i + 1, Number(id))));
  return json({ categories: await getCategories(env) });
}

async function setCategoryImage(request, env, id) {
  const cat = await env.DB.prepare('SELECT image_key FROM categories WHERE id = ?').bind(id).first();
  if (!cat) return jsonError('კატეგორია ვერ მოიძებნა', 404);
  try {
    const f = await readPhotoForm(request);
    const key = await storeImage(env, f.md || f.lg, 'cat');
    await env.DB.prepare('UPDATE categories SET image_key = ? WHERE id = ?').bind(key, id).run();
    if (cat.image_key) await deleteKeys(env, [cat.image_key]);
    return json({ categories: await getCategories(env) });
  } catch (e) {
    return jsonError(e.message, 400);
  }
}

async function clearCategoryImage(env, id) {
  const cat = await env.DB.prepare('SELECT image_key FROM categories WHERE id = ?').bind(id).first();
  await env.DB.prepare('UPDATE categories SET image_key = NULL WHERE id = ?').bind(id).run();
  if (cat?.image_key) await deleteKeys(env, [cat.image_key]);
  return json({ categories: await getCategories(env) });
}

// ---------- პაროლის შეცვლა ----------

async function changePassword(request, env, admin) {
  const { current, next } = await readJson(request);
  const row = await env.DB.prepare('SELECT pass_hash FROM admins WHERE id = ?').bind(admin.id).first();
  if (!row || !(await verifyPassword(String(current || ''), row.pass_hash))) return jsonError('მიმდინარე პაროლი არასწორია');
  if (String(next || '').length < 10) return jsonError('ახალი პაროლი უნდა იყოს მინიმუმ 10 სიმბოლო');
  await env.DB.batch([
    env.DB.prepare('UPDATE admins SET pass_hash = ? WHERE id = ?').bind(await hashPassword(String(next)), admin.id),
  ]);
  return json({ ok: true });
}

// ---------- პარამეტრები ----------

async function updateSettings(request, env) {
  const body = await readJson(request);
  const stmts = [];
  for (const k of SETTINGS_TEXT_KEYS) {
    if (k in body) stmts.push(env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(k, cleanText(body[k], 1000)));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ settings: await getSettings(env) });
}

async function setSettingImage(request, env, key) {
  try {
    const f = await readPhotoForm(request);
    // ლოგოსთვის საკმარისია საშუალო ზომა; Hero-სთვის ვინახავთ დიდსაც და საშუალოსაც
    const newKey = await storeImage(env, key === 'logo_key' ? (f.md || f.lg) : f.lg, 'site');
    const newMd = key !== 'logo_key' && f.md ? await storeImage(env, f.md, 'site') : '';
    const old = await env.DB.prepare('SELECT key, value FROM settings WHERE key IN (?, ?)').bind(key, key + '_md').all();
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key, newKey),
      env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key + '_md', newMd),
    ]);
    await deleteKeys(env, old.results.map((r) => r.value).filter((v) => v && v.startsWith('site/')));
    return json({ settings: await getSettings(env) });
  } catch (e) {
    return jsonError(e.message, 400);
  }
}

async function clearSettingImage(env, key) {
  const old = await env.DB.prepare('SELECT value FROM settings WHERE key IN (?, ?)').bind(key, key + '_md').all();
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key, ''),
    env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key + '_md', ''),
  ]);
  await deleteKeys(env, old.results.map((r) => r.value).filter((v) => v && v.startsWith('site/')));
  return json({ settings: await getSettings(env) });
}

export { SETTINGS_IMAGE_KEYS };
