// მონაცემთა ბაზიდან წაკითხვა (საჯარო გვერდებისა და ადმინისთვის)

export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const s = {};
  for (const r of results) s[r.key] = r.value;
  return s;
}

// კატეგორიები ფოტოთი: თუ კატეგორიას საკუთარი ფოტო არ აქვს, ვიღებთ ბოლო გამოქვეყნებული პროექტის ყდას
export async function getCategories(env, { withCounts = false } = {}) {
  const { results } = await env.DB.prepare(`
    SELECT c.id, c.slug, c.name, c.title, c.intro, c.sort, c.image_key,
      (SELECT COUNT(*) FROM projects p WHERE p.category_id = c.id AND p.status = 'published') AS count,
      (SELECT json_object('xs', ph.key_xs, 'sm', ph.key_sm, 'md', ph.key_md, 'lg', ph.key_lg, 'w', ph.width, 'h', ph.height) FROM projects p
         JOIN photos ph ON ph.id = COALESCE(p.cover_photo_id, (SELECT id FROM photos WHERE project_id = p.id ORDER BY sort, id LIMIT 1))
        WHERE p.category_id = c.id AND p.status = 'published'
        ORDER BY p.featured DESC, p.published_at DESC LIMIT 1) AS fallback
    FROM categories c ORDER BY c.sort, c.id`).all();
  for (const r of results) {
    const f = r.fallback ? JSON.parse(r.fallback) : null;
    delete r.fallback;
    r.fallback_xs = f?.xs || null; r.fallback_sm = f?.sm || null; r.fallback_md = f?.md || null; r.fallback_lg = f?.lg || null;
    r.fallback_w = f?.w || 0; r.fallback_h = f?.h || 0;
  }
  return results;
}

const PROJECT_CARD_SQL = `
  SELECT p.id, p.slug, p.title, p.status, p.featured, p.featured_sort, p.cover_focus, p.detail_photo_id, p.is_sample, p.category_id, p.published_at, p.updated_at,
    c.name AS category_name, c.slug AS category_slug,
    cp.key_sm AS cover_sm, cp.alt AS cover_alt, cp.key_md AS cover_md, cp.key_lg AS cover_lg, cp.width AS cover_w, cp.height AS cover_h,
    dp.key_sm AS detail_sm, dp.key_md AS detail_md, dp.key_lg AS detail_lg, dp.width AS detail_w, dp.height AS detail_h,
    (SELECT COUNT(*) FROM photos WHERE project_id = p.id) AS photo_count
  FROM projects p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN photos cp ON cp.id = COALESCE(p.cover_photo_id, (SELECT id FROM photos WHERE project_id = p.id ORDER BY sort, id LIMIT 1))
  LEFT JOIN photos dp ON dp.id = p.detail_photo_id AND dp.project_id = p.id`;

export async function listPublished(env, { categoryId = null, featuredOnly = false, excludeId = null, limit = 200 } = {}) {
  const where = ["p.status = 'published'"];
  const args = [];
  if (categoryId) { where.push('p.category_id = ?'); args.push(categoryId); }
  if (featuredOnly) where.push('p.featured = 1');
  if (excludeId) { where.push('p.id != ?'); args.push(excludeId); }
  const order = featuredOnly ? 'p.featured_sort, p.published_at DESC' : 'p.published_at DESC, p.id DESC';
  const { results } = await env.DB.prepare(`${PROJECT_CARD_SQL} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${Number(limit)}`).bind(...args).all();
  return results;
}

export async function listAllForAdmin(env) {
  const { results } = await env.DB.prepare(`${PROJECT_CARD_SQL} ORDER BY p.status = 'draft' DESC, p.updated_at DESC, p.id DESC`).all();
  return results;
}

export async function getProjectBySlug(env, slug) {
  let p = await env.DB.prepare(`SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM projects p
    LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = ?`).bind(slug).first();
  if (p) return { project: p };
  const r = await env.DB.prepare('SELECT p.slug FROM slug_redirects r JOIN projects p ON p.id = r.project_id WHERE r.old_slug = ?').bind(slug).first();
  if (r) return { redirect: r.slug };
  return {};
}

export async function getProjectById(env, id) {
  return env.DB.prepare(`SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM projects p
    LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`).bind(id).first();
}

export async function getPhotos(env, projectId) {
  const { results } = await env.DB.prepare('SELECT id, key_lg, key_md, key_sm, key_xs, alt, width, height, sort FROM photos WHERE project_id = ? ORDER BY sort, id').bind(projectId).all();
  return results;
}

// ყდის ფოტო პირველ ადგილზე, დანარჩენი — მფლობელის თანმიმდევრობით
export function orderWithCover(photos, coverId) {
  const cover = photos.find((p) => p.id === coverId);
  if (!cover) return photos;
  return [cover, ...photos.filter((p) => p.id !== coverId)];
}
