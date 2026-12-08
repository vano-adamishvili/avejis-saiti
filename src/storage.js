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

// არსებობს თუ არა ფაილი (საწყისი ფოტოები კოდთან ერთად ინახება და აქ ითვლება არსებულად)
export async function objectExists(env, key) {
  if (!key) return false;
  if (key.startsWith('seed/')) {
    if (!/^seed\/\d{3}-(lg|md|sm)\.jpg$/.test(key) || !env.ASSETS) return false;
    const r = await env.ASSETS.fetch(new Request('https://assets.local/' + key, { method: 'HEAD' }));
    return r.ok;
  }
  if (env.PHOTOS) return !!(await env.PHOTOS.head(key));
  if (env.PHOTOS_KV) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await env.PHOTOS_KV.getWithMetadata(key, { type: 'stream' });
      if (r.value) { await r.value.cancel().catch(() => {}); return true; }
      await new Promise((res) => setTimeout(res, 400));
    }
  }
  return false;
}
