// ფოტოების საცავი: R2 (თუ PHOTOS მიბმულია) ან Workers KV (PHOTOS_KV) — KV-ს ბარათის მიბმა არ სჭირდება.

export async function putObject(env, key, bytes, contentType) {
  if (env.PHOTOS) {
    await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' } });
  } else if (env.PHOTOS_KV) {
    await env.PHOTOS_KV.put(key, bytes, { metadata: { contentType } });
  } else {
    throw new Error('ფოტოების საცავი არ არის მიბმული');
  }
}

// აბრუნებს { body, contentType } ან null
export async function getObject(env, key) {
  if (env.PHOTOS) {
    const obj = await env.PHOTOS.get(key);
    return obj ? { body: obj.body, contentType: obj.httpMetadata?.contentType || 'image/jpeg' } : null;
  }
  if (env.PHOTOS_KV) {
    const r = await env.PHOTOS_KV.getWithMetadata(key, { type: 'stream' });
    return r.value ? { body: r.value, contentType: r.metadata?.contentType || 'image/jpeg' } : null;
  }
  return null;
}

export async function deleteObjects(env, keys) {
  const list = keys.filter(Boolean);
  if (!list.length) return;
  if (env.PHOTOS) await env.PHOTOS.delete(list);
  else if (env.PHOTOS_KV) await Promise.all(list.map((k) => env.PHOTOS_KV.delete(k)));
}
