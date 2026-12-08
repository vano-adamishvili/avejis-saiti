// საჯარო გვერდები სერვერზე იქმნება, რათა Open Graph მონაცემები პირველივე HTML პასუხში იყოს.
import { esc, imgUrl, digitsOnly, telHref, safeUrl, truncate } from './util.js';
import { getSettings, getCategories, listPublished, getProjectBySlug, getPhotos, orderWithCover } from './data.js';
import { getAdmin } from './auth.js';

const ASSET_V = '3';

function html(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // კონტენტი ადმინიდან იცვლება, ამიტომ HTML-ს ხანგრძლივად არ ვაქეშებთ
      'cache-control': 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      ...extra,
    },
  });
}

// ხელმისაწვდომი საკონტაქტო არხები; ცარიელი არხი არ ჩანს
export function channels(s) {
  const wa = digitsOnly(s.whatsapp);
  return {
    whatsapp: wa ? `https://wa.me/${wa}` : '',
    messenger: safeUrl(s.messenger_url),
    facebook: safeUrl(s.facebook_url),
    instagram: safeUrl(s.instagram_url),
    phone: telHref(s.phone),
    phoneLabel: s.phone || '',
    phone2: telHref(s.phone2),
    phone2Label: s.phone2 || '',
  };
}

const ICONS = {
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.7-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3Z"/></svg>',
  messenger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C6.4 2 2 6.1 2 11.6c0 2.9 1.2 5.4 3.2 7.1V22l2.9-1.6c1.2.3 2.5.5 3.9.5 5.6 0 10-4.1 10-9.6S17.6 2 12 2Zm1 12.9-2.6-2.7-5 2.7 5.5-5.8 2.6 2.7 5-2.7-5.5 5.8Z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.6V4.4a21 21 0 0 0-2.4-.1c-2.4 0-4 1.4-4 4.1v2.4H7.6V14h2.7v8h3.2Z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4ZM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM21.9 7.1a5.8 5.8 0 0 0-1.6-4A5.8 5.8 0 0 0 16.3 1.5C14.7 1.4 9.3 1.4 7.7 1.5a5.8 5.8 0 0 0-4 1.6 5.8 5.8 0 0 0-1.6 4c-.1 1.6-.1 7 0 8.6a5.8 5.8 0 0 0 1.6 4 5.8 5.8 0 0 0 4 1.6c1.6.1 7 .1 8.6 0a5.8 5.8 0 0 0 4-1.6 5.8 5.8 0 0 0 1.6-4c.1-1.6.1-7 0-8.6Zm-2.1 10.4a3.3 3.3 0 0 1-1.8 1.8c-1.3.5-4.3.4-5.7.4s-4.4.1-5.7-.4a3.3 3.3 0 0 1-1.8-1.8c-.5-1.3-.4-4.3-.4-5.7s-.1-4.4.4-5.7A3.3 3.3 0 0 1 6.6 4.3C7.9 3.8 10.9 3.9 12.3 3.9s4.4-.1 5.7.4a3.3 3.3 0 0 1 1.8 1.8c.5 1.3.4 4.3.4 5.7s.1 4.4-.4 5.7Z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.2 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.3.2 2.5.6 3.6a1 1 0 0 1-.3 1l-2.2 2.2Z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2Zm0 0"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3 1.4 1.4Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.2 5.3 19.9 12l-6.7 6.7-1.4-1.4 4.3-4.3H4v-2h12.1l-4.3-4.3 1.4-1.4Z"/></svg>',
};

function channelButtons(ch, { large = false } = {}) {
  const items = [];
  if (ch.whatsapp) items.push(`<a class="ch ch-wa" href="${esc(ch.whatsapp)}" target="_blank" rel="noopener">${ICONS.whatsapp}<span>WhatsApp</span></a>`);
  if (ch.messenger) items.push(`<a class="ch ch-ms" href="${esc(ch.messenger)}" target="_blank" rel="noopener">${ICONS.messenger}<span>Messenger</span></a>`);
  if (ch.facebook) items.push(`<a class="ch ch-fb" href="${esc(ch.facebook)}" target="_blank" rel="noopener">${ICONS.facebook}<span>Facebook გვერდი</span></a>`);
  if (ch.phone) items.push(`<a class="ch ch-ph" href="${esc(ch.phone)}">${ICONS.phone}<span>დარეკვა${large ? ` · ${esc(ch.phoneLabel)}` : ''}</span></a>`);
  return items.join('');
}

function layout({ s, url, title, description = '', image = null, body, ogType = 'website', noindex = false, bodyClass = '', canonical = null }) {
  const site = s.business_name || 'ავეჯის სახელოსნო';
  const fullTitle = title ? `${title} — ${site}` : site;
  const canon = canonical || url.origin + url.pathname;
  const ch = channels(s);
  const logo = s.logo_key ? `<img src="${esc(imgUrl(s.logo_key))}" alt="" class="logo-img" width="40" height="40">` : '';
  const ogImg = image ? `
  <meta property="og:image" content="${esc(url.origin + imgUrl(image.key))}">
  ${image.width ? `<meta property="og:image:width" content="${image.width}"><meta property="og:image:height" content="${image.height}">` : ''}
  <meta property="og:image:alt" content="${esc(title || site)}">
  <meta name="twitter:image" content="${esc(url.origin + imgUrl(image.key))}">` : '';
  const hasChannels = ch.whatsapp || ch.messenger || ch.facebook || ch.phone;
  const config = { whatsapp: ch.whatsapp, messenger: ch.messenger, facebook: ch.facebook, phone: ch.phone };

  return `<!doctype html>
<html lang="ka">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(description)}">
  ${noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
  <link rel="canonical" href="${esc(canon)}">
  <meta property="og:site_name" content="${esc(site)}">
  <meta property="og:locale" content="ka_GE">
  <meta property="og:type" content="${ogType}">
  <meta property="og:title" content="${esc(title || site)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canon)}">${ogImg}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#f7f3ec">
  <link rel="icon" href="${s.logo_key ? esc(imgUrl(s.logo_key)) : '/assets/favicon.svg'}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Georgian:wght@400;500;600;700&family=Noto+Serif+Georgian:wght@600;700&display=swap">
  <link rel="stylesheet" href="/assets/site.css?v=${ASSET_V}">
</head>
<body class="${bodyClass}">
  <a class="skip" href="#main">მთავარ შინაარსზე გადასვლა</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">${logo}<span>${esc(site)}</span></a>
      <nav class="nav" aria-label="მთავარი მენიუ">
        <a href="/projects">ნამუშევრები</a>
        <a href="/contact">კონტაქტი</a>
      </nav>
    </div>
  </header>
  <main id="main">${body}</main>
  <footer class="site-footer">
    <div class="wrap footer-inner">
      <div>
        <strong>${esc(site)}</strong>
        <p class="muted">ავეჯი შეკვეთით. ფასი, ზომები და ვადა ინდივიდუალურად თანხმდება.</p>
      </div>
      <div class="footer-links">
        <a href="/projects">ნამუშევრები</a>
        <a href="/contact">კონტაქტი</a>
        ${ch.facebook ? `<a href="${esc(ch.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ''}
        ${ch.instagram ? `<a href="${esc(ch.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ''}
      </div>
    </div>
  </footer>
  ${hasChannels ? `
  <div class="fab" data-fab>
    <div class="fab-panel" id="fab-panel" role="dialog" aria-label="დაგვიკავშირდით" hidden>
      <p class="fab-title">დაგვიკავშირდით</p>
      <div class="channels">${channelButtons(ch)}</div>
    </div>
    <button class="fab-btn" type="button" aria-expanded="false" aria-controls="fab-panel">${ICONS.chat}<span>მოგვწერეთ</span></button>
  </div>` : ''}
  <script>window.SITE=${JSON.stringify(config).replace(/</g, '\\u003c')}</script>
  <script src="/assets/site.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

// ფოტოს ვერსიები: sm (≈640px სიგანე, ბარათები), md (≈1080px, პროექტის გვერდი/ტელეფონი), lg (≤2000px, გადიდება)
export function photoSet(ph) {
  const w = Number(ph.width) || 0, h = Number(ph.height) || 0;
  const set = [];
  if (ph.key_md) {
    if (ph.key_sm && w) set.push([ph.key_sm, Math.min(640, w)]);
    if (w) set.push([ph.key_md, Math.min(1080, w)]);
  } else if (ph.key_sm && w && h) {
    // ძველი ატვირთვა: sm = 720px გრძელი გვერდით
    set.push([ph.key_sm, Math.round(Math.min(1, 720 / Math.max(w, h)) * w)]);
  }
  if (ph.key_lg && w) set.push([ph.key_lg, w]);
  const uniq = [];
  for (const [k, ww] of set) if (!uniq.some((u) => u[1] >= ww)) uniq.push([k, ww]);
  return {
    srcset: uniq.map(([k, ww]) => `${imgUrl(k)} ${ww}w`).join(', '),
    sm: ph.key_sm || ph.key_md || ph.key_lg,
    md: ph.key_md || ph.key_lg,
    lg: ph.key_lg,
    w, h,
  };
}

function img(ph, { sizes, alt = '', loading = 'lazy', priority = false, cls = '', fallback = 'sm' } = {}) {
  const v = photoSet(ph);
  const dims = v.w && v.h ? `width="${v.w}" height="${v.h}"` : '';
  return `<img ${cls ? `class="${cls}"` : ''} src="${esc(imgUrl(v[fallback]))}" ${v.srcset ? `srcset="${esc(v.srcset)}" sizes="${esc(sizes)}"` : ''} alt="${esc(alt)}" ${dims} loading="${loading}" decoding="async"${priority ? ' fetchpriority="high"' : ''}>`;
}

const CARD_SIZES = '(min-width: 1200px) 380px, (min-width: 760px) 31vw, 47vw';

function projectCard(p, { eager = false } = {}) {
  const cover = { key_sm: p.cover_sm, key_md: p.cover_md, key_lg: p.cover_lg, width: p.cover_w, height: p.cover_h };
  return `<a class="card" href="/projects/${esc(p.slug)}">
    <div class="card-img">${p.cover_sm || p.cover_lg ? img(cover, { sizes: CARD_SIZES, alt: p.title, loading: eager ? 'eager' : 'lazy' }) : ''}
      ${p.photo_count > 1 ? `<span class="card-count" aria-label="${p.photo_count} ფოტო">${p.photo_count}</span>` : ''}</div>
    <div class="card-body">
      <h3>${esc(p.title)}</h3>
      ${p.category_name ? `<span class="card-cat">${esc(p.category_name)}</span>` : ''}
    </div>
  </a>`;
}

// ---------------- მთავარი გვერდი ----------------
export async function homePage(env, url) {
  const [s, cats, featured] = await Promise.all([getSettings(env), getCategories(env), listPublished(env, { featuredOnly: true, limit: 12 })]);
  // Hero ფოტო: ადმინიდან არჩეული, ან პირველი შერჩეული პროექტის ყდა
  let heroPhoto = null, heroProject = null;
  if (s.hero_image_key) {
    heroPhoto = { key_lg: s.hero_image_key, key_md: s.hero_image_key_md || '', width: 0, height: 0 };
  } else {
    heroProject = featured[0] || (await listPublished(env, { limit: 1 }))[0] || null;
    if (heroProject) heroPhoto = { key_sm: heroProject.cover_sm, key_md: heroProject.cover_md, key_lg: heroProject.cover_lg, width: heroProject.cover_w, height: heroProject.cover_h };
  }
  const heroKey = heroPhoto?.key_lg || '';
  const heroMobileKey = s.hero_image_mobile_key;
  const ch = channels(s);
  const contactHref = ch.whatsapp || ch.messenger || ch.facebook || '/contact';
  const visibleCats = cats.filter((c) => c.count > 0 || c.image_key);

  let heroImg = '';
  if (heroPhoto) {
    const v = photoSet(heroPhoto);
    const deskSet = v.srcset || `${imgUrl(heroPhoto.key_md || heroPhoto.key_lg)} 1080w, ${imgUrl(heroPhoto.key_lg)} 2000w`;
    heroImg = `<picture class="hero-media">
      ${heroMobileKey ? `<source media="(max-width: 700px)" srcset="${esc(imgUrl(s.hero_image_mobile_key_md || heroMobileKey))}">` : ''}
      <img src="${esc(imgUrl(heroPhoto.key_md || heroPhoto.key_lg))}" srcset="${esc(deskSet)}" sizes="100vw" alt="" fetchpriority="high" decoding="async">
    </picture>`;
  }

  const hero = `
  <section class="hero ${heroKey ? '' : 'hero-plain'}" style="--pos:${esc(s.hero_position || '50% 50%')};--pos-m:${esc(s.hero_position_mobile || s.hero_position || '50% 50%')}">
    <div class="hero-visual">
      ${heroImg}
      ${heroProject ? `<a class="hero-tag" href="/projects/${esc(heroProject.slug)}">${esc(heroProject.title)} ${ICONS.arrow}</a>` : ''}
    </div>
    <div class="hero-panel">
      <div class="wrap hero-content">
        <h1>${esc(s.hero_title || 'ავეჯი თქვენი სივრცისთვის')}</h1>
        ${s.hero_text ? `<p class="hero-text">${esc(s.hero_text)}</p>` : ''}
        <div class="hero-actions">
          <a class="btn btn-primary" href="/projects">ნამუშევრების ნახვა</a>
          <a class="btn btn-ghost hero-contact" href="${esc(contactHref)}" ${contactHref.startsWith('http') ? 'target="_blank" rel="noopener"' : ''} data-open-fab>მოგვწერეთ</a>
        </div>
      </div>
    </div>
  </section>`;

  const catSection = visibleCats.length ? `
  <section class="section wrap" aria-labelledby="cats-h">
    <div class="section-head"><h2 id="cats-h">კატეგორიები</h2><a class="link-arrow" href="/projects">ყველა ნამუშევარი ${ICONS.arrow}</a></div>
    <div class="cats">
      ${visibleCats.map((c, i) => {
        // პირველი ფილა ტელეფონზე მთელ სიგანეზეა, დანარჩენი — ნახევარზე
        const sizes = i === 0 ? '(min-width: 1100px) 230px, (min-width: 760px) 31vw, 94vw' : '(min-width: 1100px) 230px, (min-width: 760px) 31vw, 47vw';
        let tile = '';
        if (c.image_key) tile = `<img src="${esc(imgUrl(c.image_key))}" alt="" loading="lazy" decoding="async">`;
        else if (c.fallback_sm) tile = img({ key_sm: c.fallback_sm, key_md: c.fallback_md, key_lg: c.fallback_lg, width: c.fallback_w, height: c.fallback_h }, { sizes, loading: 'lazy' });
        return `<a class="cat" href="/category/${esc(c.slug)}">
          ${tile}
          <span class="cat-name">${esc(c.name)}${c.count ? `<small>${c.count} ნამუშევარი</small>` : ''}</span>
        </a>`;
      }).join('')}
    </div>
  </section>` : '';

  const featSection = featured.length ? `
  <section class="section wrap" aria-labelledby="feat-h">
    <div class="section-head"><h2 id="feat-h">შერჩეული პროექტები</h2></div>
    <div class="grid">${featured.map((p) => projectCard(p)).join('')}</div>
  </section>` : '';

  const body = `${hero}${catSection}${featSection}${ctaBlock(s, ch)}`;
  return html(layout({
    s, url, title: '', description: s.hero_text || s.hero_title || '', bodyClass: 'home',
    image: heroKey ? { key: heroKey } : null, body,
  }));
}

function ctaBlock(s, ch) {
  return `
  <section class="cta-band">
    <div class="wrap cta-inner">
      <div>
        <h2>${esc(s.cta_title || 'გაქვთ იდეა ან ესკიზი?')}</h2>
        ${s.cta_text ? `<p>${esc(s.cta_text)}</p>` : ''}
      </div>
      <div class="channels channels-row">${channelButtons(ch) || '<a class="btn btn-primary" href="/contact">კონტაქტი</a>'}</div>
    </div>
  </section>`;
}

// ---------------- ყველა პროექტი / კატეგორია ----------------
export async function projectsPage(env, url, categorySlug = null) {
  const [s, cats] = await Promise.all([getSettings(env), getCategories(env)]);
  let cat = null;
  if (categorySlug) {
    cat = cats.find((c) => c.slug === categorySlug);
    if (!cat) return notFound(env, url, s);
  }
  const projects = await listPublished(env, { categoryId: cat?.id });
  const filters = `
    <nav class="filters" aria-label="კატეგორიები">
      <a href="/projects" class="chip ${!cat ? 'active' : ''}" ${!cat ? 'aria-current="page"' : ''}>ყველა</a>
      ${cats.filter((c) => c.count > 0 || c.id === cat?.id).map((c) => `<a href="/category/${esc(c.slug)}" class="chip ${cat?.id === c.id ? 'active' : ''}" ${cat?.id === c.id ? 'aria-current="page"' : ''}>${esc(c.name)} <small>${c.count}</small></a>`).join('')}
    </nav>`;
  const title = cat ? cat.name : 'ნამუშევრები';
  const body = `
  <section class="wrap page-head">
    <h1>${esc(title)}</h1>
    <p class="muted">${cat ? `დასრულებული ნამუშევრები — ${esc(cat.name)}` : 'ჩვენი დასრულებული ნამუშევრები. აირჩიეთ კატეგორია.'}</p>
    ${filters}
  </section>
  <section class="wrap section-tight">
    ${projects.length ? `<div class="grid">${projects.map((p, i) => projectCard(p, { eager: i < 4 })).join('')}</div>` : '<p class="empty">ამ კატეგორიაში ჯერ ნამუშევარი არ დამატებულა.</p>'}
  </section>
  ${ctaBlock(s, channels(s))}`;
  const first = projects[0];
  return html(layout({
    s, url, title, body,
    description: cat ? `${cat.name} — დასრულებული ნამუშევრები` : 'დასრულებული ნამუშევრები: სამზარეულო, საძინებელი, გარდერობი და სხვა.',
    image: first?.cover_lg ? { key: first.cover_lg } : null,
  }));
}

// ---------------- ერთი პროექტი ----------------
export async function projectPage(env, url, request, slug) {
  const s = await getSettings(env);
  const r = await getProjectBySlug(env, slug);
  if (r.redirect) return Response.redirect(`${url.origin}/projects/${encodeURIComponent(r.redirect)}`, 301);
  const p = r.project;
  if (!p) return notFound(env, url, s);
  let preview = false;
  if (p.status !== 'published') {
    const admin = await getAdmin(request, env);
    if (!admin) return notFound(env, url, s);
    preview = true;
  }
  const photos = orderWithCover(await getPhotos(env, p.id), p.cover_photo_id);
  const cover = photos[0];
  const related = p.category_id ? await listPublished(env, { categoryId: p.category_id, excludeId: p.id, limit: 6 }) : [];
  const ch = channels(s);
  const projectUrl = `${url.origin}/projects/${p.slug}`;

  const details = [
    ['მასალა', p.material], ['ფერი', p.color], ['ზომები', p.dimensions], ['დამატებითი დეტალები', p.details],
  ].filter(([, v]) => v && v.trim());

  // გალერეა: ტელეფონზე თითით გადასაფურცლი ჩარჩო, ქვემოთ მინიატურები; დაჭერით — სრული ეკრანი
  const MAIN_SIZES = '(min-width: 1200px) 760px, (min-width: 760px) 64vw, 100vw';
  const gallery = photos.length ? `
    <section class="pg" data-gallery aria-label="ფოტოები">
      <div class="pg-stage" data-fab-avoid>
        <div class="pg-track" tabindex="0" aria-label="ფოტოები, გადაფურცლეთ">
          ${photos.map((ph, i) => {
            const v = photoSet(ph);
            return `<a class="pg-slide" href="${esc(imgUrl(v.lg))}" data-index="${i}" data-srcset="${esc(v.srcset)}" data-src="${esc(imgUrl(v.md))}" data-w="${v.w}" data-h="${v.h}" aria-label="ფოტო ${i + 1} — სრულ ეკრანზე გახსნა">
              ${img(ph, { sizes: MAIN_SIZES, alt: `${p.title} — ფოტო ${i + 1}`, loading: i === 0 ? 'eager' : 'lazy', priority: i === 0, fallback: 'md' })}
            </a>`;
          }).join('')}
        </div>
        ${photos.length > 1 ? `<button class="pg-nav pg-prev" type="button" aria-label="წინა ფოტო">‹</button><button class="pg-nav pg-next" type="button" aria-label="შემდეგი ფოტო">›</button>
        <div class="pg-count" aria-live="polite"><span data-cur>1</span> / ${photos.length}</div>` : ''}
        <button class="pg-zoom" type="button" aria-label="სრულ ეკრანზე გახსნა"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h6v2H6v4H4V4Zm10 0h6v6h-2V6h-4V4ZM4 14h2v4h4v2H4v-6Zm14 0h2v6h-6v-2h4v-4Z"/></svg></button>
      </div>
      ${photos.length > 1 ? `<div class="pg-thumbs" role="tablist" aria-label="ფოტოს არჩევა">
        ${photos.map((ph, i) => `<button type="button" class="pg-thumb${i === 0 ? ' is-active' : ''}" data-to="${i}" role="tab" aria-selected="${i === 0}" aria-label="ფოტო ${i + 1}">
          <img src="${esc(imgUrl(photoSet(ph).sm))}" alt="" loading="lazy" decoding="async" width="72" height="72"></button>`).join('')}
      </div>` : ''}
    </section>` : '';

  const body = `
  ${preview ? `<div class="preview-bar">წინასწარი ნახვა — ეს პროექტი ${p.status === 'draft' ? 'შავ მონახაზშია და' : ''} სტუმრებისთვის არ ჩანს. <a href="/admin/#/projects/${p.id}">ადმინში დაბრუნება</a></div>` : ''}
  <article class="wrap project">
    <nav class="crumbs" aria-label="ნავიგაცია">
      <a href="/projects">ნამუშევრები</a>
      ${p.category_slug ? `<span>/</span><a href="/category/${esc(p.category_slug)}">${esc(p.category_name)}</a>` : ''}
    </nav>
    <header class="project-head">
      <h1>${esc(p.title)}</h1>
      ${p.description ? `<p class="lead">${esc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
    </header>
    ${gallery}
    <div class="project-cta" data-fab-avoid>
      <button class="btn btn-primary btn-big" type="button" data-similar data-title="${esc(p.title)}" data-url="${esc(projectUrl)}">მსგავსი ავეჯი მინდა</button>
      <p class="muted small">ფასი, ზომები და ვადა ინდივიდუალურად თანხმდება.</p>
    </div>
    ${details.length ? `<dl class="details">${details.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v).replace(/\n/g, '<br>')}</dd></div>`).join('')}</dl>` : ''}
  </article>
  ${related.length ? `
  <section class="section wrap">
    <div class="section-head"><h2>სხვა ნამუშევრები${p.category_name ? ` — ${esc(p.category_name)}` : ''}</h2>
    ${p.category_slug ? `<a class="link-arrow" href="/category/${esc(p.category_slug)}">ყველა ${ICONS.arrow}</a>` : ''}</div>
    <div class="grid">${related.map((x) => projectCard(x)).join('')}</div>
  </section>` : ''}
  ${similarSheet(ch)}
  ${lightbox()}`;

  return html(layout({
    s, url, title: p.title, body, ogType: 'article', noindex: preview, canonical: projectUrl,
    description: truncate(p.description || `${p.category_name || 'ავეჯი'} შეკვეთით — ${s.business_name || ''}`, 200),
    image: cover ? { key: cover.key_lg, width: cover.width, height: cover.height } : null,
  }), 200, preview ? { 'cache-control': 'private, no-store' } : {});
}

function similarSheet(ch) {
  return `
  <div class="sheet" id="similar-sheet" hidden>
    <div class="sheet-backdrop" data-close></div>
    <div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="similar-h">
      <button class="icon-btn sheet-close" type="button" data-close aria-label="დახურვა">${ICONS.close}</button>
      <h2 id="similar-h">მსგავსი ავეჯი მინდა</h2>
      <label class="small muted" for="similar-text">შეტყობინება (შეგიძლიათ შეცვალოთ)</label>
      <textarea id="similar-text" rows="5"></textarea>
      <div class="channels">
        ${ch.whatsapp ? `<button type="button" class="ch ch-wa" data-send="whatsapp">${ICONS.whatsapp}<span>WhatsApp-ით გაგზავნა</span></button>` : ''}
        ${ch.messenger ? `<button type="button" class="ch ch-ms" data-send="messenger">${ICONS.messenger}<span>კოპირება და Messenger</span></button>` : ''}
        ${!ch.messenger && ch.facebook ? `<button type="button" class="ch ch-fb" data-send="facebook">${ICONS.facebook}<span>ტექსტის კოპირება და Facebook-ის გახსნა</span></button>` : ''}
        <button type="button" class="ch ch-copy" data-send="copy"><span>მხოლოდ ტექსტის კოპირება</span></button>
        ${ch.phone ? `<a class="ch ch-ph" href="${esc(ch.phone)}">${ICONS.phone}<span>დარეკვა</span></a>` : ''}
      </div>
      <p class="copied small" role="status" aria-live="polite"></p>
    </div>
  </div>`;
}

function lightbox() {
  return `
  <div class="lb" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="ფოტოს დათვალიერება">
    <div class="lb-track"></div>
    <div class="lb-spin" aria-hidden="true"></div>
    <button class="lb-btn lb-close" type="button" aria-label="დახურვა">${ICONS.close}</button>
    <button class="lb-btn lb-prev" type="button" aria-label="წინა ფოტო">‹</button>
    <button class="lb-btn lb-next" type="button" aria-label="შემდეგი ფოტო">›</button>
    <div class="lb-count" aria-live="polite"></div>
  </div>`;
}

// ---------------- კონტაქტი ----------------
export async function contactPage(env, url) {
  const s = await getSettings(env);
  const ch = channels(s);
  const rows = [];
  if (ch.phone) rows.push(`<div class="c-row"><span class="c-label">ტელეფონი</span><a class="c-value" href="${esc(ch.phone)}">${esc(ch.phoneLabel)}</a><a class="btn btn-primary" href="${esc(ch.phone)}">${ICONS.phone} დარეკვა</a></div>`);
  if (ch.phone2) rows.push(`<div class="c-row"><span class="c-label">დამატებითი ნომერი</span><a class="c-value" href="${esc(ch.phone2)}">${esc(ch.phone2Label)}</a><a class="btn btn-ghost" href="${esc(ch.phone2)}">${ICONS.phone} დარეკვა</a></div>`);
  if (ch.whatsapp) rows.push(`<div class="c-row"><span class="c-label">WhatsApp</span><span class="c-value">${esc(s.whatsapp)}</span><a class="btn btn-wa" href="${esc(ch.whatsapp)}" target="_blank" rel="noopener">${ICONS.whatsapp} მოგვწერეთ</a></div>`);
  if (ch.messenger) rows.push(`<div class="c-row"><span class="c-label">Messenger</span><span class="c-value"></span><a class="btn btn-ghost" href="${esc(ch.messenger)}" target="_blank" rel="noopener">${ICONS.messenger} გახსნა</a></div>`);
  if (ch.facebook) rows.push(`<div class="c-row"><span class="c-label">Facebook</span><span class="c-value">ჩვენი გვერდი</span><a class="btn btn-ghost" href="${esc(ch.facebook)}" target="_blank" rel="noopener">${ICONS.facebook} გახსნა</a></div>`);
  if (ch.instagram) rows.push(`<div class="c-row"><span class="c-label">Instagram</span><span class="c-value"></span><a class="btn btn-ghost" href="${esc(ch.instagram)}" target="_blank" rel="noopener">${ICONS.instagram} გახსნა</a></div>`);
  if (s.service_area) rows.push(`<div class="c-row"><span class="c-label">მომსახურების ზონა</span><span class="c-value">${esc(s.service_area)}</span></div>`);
  if (s.work_hours) rows.push(`<div class="c-row"><span class="c-label">სამუშაო საათები</span><span class="c-value">${esc(s.work_hours).replace(/\n/g, '<br>')}</span></div>`);
  const body = `
  <section class="wrap page-head">
    <h1>კონტაქტი</h1>
    <p class="muted">შეკვეთის დეტალებს — ზომებს, მასალას, ფასსა და ვადას — მიმოწერით ან ტელეფონით შევათანხმებთ. ანგარიშის შექმნა საჭირო არ არის.</p>
  </section>
  <section class="wrap contact-list">${rows.join('') || '<p class="empty">საკონტაქტო ინფორმაცია მალე დაემატება.</p>'}</section>`;
  return html(layout({ s, url, title: 'კონტაქტი', description: `დაუკავშირდით: ${s.business_name || ''}`, body }));
}

export async function notFound(env, url, s = null) {
  s = s || (await getSettings(env));
  const body = `<section class="wrap page-head nf"><h1>გვერდი ვერ მოიძებნა</h1>
    <p class="muted">შესაძლოა ბმული შეიცვალა ან ნამუშევარი წაიშალა.</p>
    <p><a class="btn btn-primary" href="/projects">ყველა ნამუშევარი</a></p></section>`;
  const r = html(layout({ s, url, title: 'ვერ მოიძებნა', body, noindex: true }), 404);
  return r;
}

export async function sitemap(env, url) {
  const [cats, projects] = await Promise.all([getCategories(env), listPublished(env, { limit: 5000 })]);
  const urls = ['/', '/projects', '/contact', ...cats.filter((c) => c.count).map((c) => `/category/${c.slug}`), ...projects.map((p) => `/projects/${p.slug}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(url.origin + u)}</loc></url>`).join('')}</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
