// საჯარო გვერდები სერვერზე იქმნება, რათა Open Graph მონაცემები პირველივე HTML პასუხში იყოს.
import { esc, imgUrl, digitsOnly, telHref, safeUrl, truncate, origin } from './util.js';
import { getSettings, getCategories, listPublished, getProjectBySlug, getPhotos, orderWithCover } from './data.js';
import { getAdmin } from './auth.js';

const ASSET_V = '6';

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

function layout({ s, url, base, title, docTitle = '', description = '', image = null, body, ogType = 'website', noindex = false, bodyClass = '', canonical = null, jsonld = [] }) {
  const site = s.business_name || 'ავეჯის სახელოსნო';
  base = base || url.origin;
  const fullTitle = docTitle || (title ? `${title} | ${site}` : site);
  const canon = canonical || base + url.pathname;
  const ch = channels(s);
  const logo = s.logo_key ? `<img src="${esc(imgUrl(s.logo_key))}" alt="" class="logo-img" width="40" height="40">` : '';
  const ogImg = image ? `
  <meta property="og:image" content="${esc(base + imgUrl(image.key))}">
  ${image.width ? `<meta property="og:image:width" content="${image.width}"><meta property="og:image:height" content="${image.height}">` : ''}
  <meta property="og:image:alt" content="${esc(image.alt || title || site)}">
  <meta name="twitter:image" content="${esc(base + imgUrl(image.key))}">` : '';
  const ld = jsonld.filter(Boolean).map((o) => `\n  <script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('');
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
  <meta property="og:title" content="${esc(title || fullTitle)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canon)}">${ogImg}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#F5F2EC">
  <link rel="icon" href="${s.logo_key ? esc(imgUrl(s.logo_key)) : '/assets/favicon.svg'}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Georgian:wght@400;500;600;700&family=Noto+Serif+Georgian:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/assets/site.css?v=${ASSET_V}">
  ${ld}
  <script>addEventListener('pagereveal',function(e){var t=e.viewTransition;if(t){var n=function(){};t.ready.catch(n);t.finished.catch(n);t.updateCallbackDone.catch(n);}});</script>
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
    xs: ph.key_xs || ph.key_sm || ph.key_md || ph.key_lg,
    sm: ph.key_sm || ph.key_md || ph.key_lg,
    md: ph.key_md || ph.key_lg,
    lg: ph.key_lg,
    w, h,
  };
}

function img(ph, { sizes, alt = '', loading = 'lazy', priority = false, low = false, cls = '', fallback = 'sm' } = {}) {
  const v = photoSet(ph);
  const dims = v.w && v.h ? `width="${v.w}" height="${v.h}"` : '';
  return `<img ${cls ? `class="${cls}"` : ''} src="${esc(imgUrl(v[fallback]))}" ${v.srcset ? `srcset="${esc(v.srcset)}" sizes="${esc(sizes)}"` : ''} alt="${esc(alt)}" ${dims} loading="${loading}" decoding="async"${priority ? ' fetchpriority="high"' : low ? ' fetchpriority="low"' : ''}>`;
}

// ფოკუსი: „x% y%“, რომ ჭრისას ავეჯის მთავარი დეტალი კადრში დარჩეს
function focusOf(v) {
  return /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/.test(v || '') ? v : '50% 50%';
}

function coverOf(p) {
  return { key_sm: p.cover_sm, key_md: p.cover_md, key_lg: p.cover_lg, width: p.cover_w, height: p.cover_h, alt: p.cover_alt || '' };
}

// გალერეის ელემენტი ბუნებრივი პროპორციით: ფართო და პორტრეტული კადრები ერთ რიგში ენაცვლება
// ტელეფონზე ბარათისთვის საკმარისია sm (640px): „min(…, 210px)“ ზღუდავს არჩევანს მაღალი სიმკვრივის ეკრანზეც
const WORK_SIZES = '(min-width: 1200px) 520px, (min-width: 760px) 40vw, min(calc(100vw - 32px), 210px)';
// ტელეფონზე დიდი ფოტოსთვის md (1080px) საკმარისია; lg მხოლოდ გადიდებისას იტვირთება
const PHONE_CAP = 'min(100vw, 360px)';
function workItem(p, { eager = false } = {}) {
  const ar = p.cover_w && p.cover_h ? Math.min(1.8, Math.max(0.6, p.cover_w / p.cover_h)) : 0.75;
  const arS = ar.toFixed(3);
  return `<a class="work" href="/projects/${esc(p.slug)}" style="--ar:${arS};flex-grow:${Math.round(ar * 100)}" data-vt>
    <span class="work-img">${p.cover_sm || p.cover_lg ? img(coverOf(p), { sizes: WORK_SIZES, alt: '', loading: eager ? 'eager' : 'lazy', fallback: 'md' }) : ''}</span>
    <span class="work-title">${esc(p.title)}</span>
    <span class="work-meta">${p.category_name ? esc(p.category_name) : ''}${p.photo_count > 1 ? `<span>${p.photo_count} ფოტო</span>` : ''}</span>
  </a>`;
}

function worksGrid(list, eagerCount = 0) {
  return `<div class="works">${list.map((p, i) => workItem(p, { eager: i < eagerCount })).join('')}</div>`;
}

// ---------------- მთავარი გვერდი ----------------

// WhatsApp-ის მზა შეტყობინება კონკრეტულ ნამუშევარზე
export function similarText(title, link) {
  return `გამარჯობა! მომეწონა თქვენი ნამუშევარი „${title}“. მაინტერესებს მსგავსი ავეჯის დამზადება ჩემი ზომებით. ${link}`;
}
const GENERAL_TEXT = 'გამარჯობა! მაინტერესებს ავეჯის დამზადება ჩემი ზომებით.';
function waLink(ch, text) {
  return `${ch.whatsapp}?text=${encodeURIComponent(text)}`;
}

function orgLd(s, base, ch) {
  const o = { '@context': 'https://schema.org', '@type': 'Organization', name: s.business_name || 'ავეჯის სახელოსნო', url: base + '/' };
  if (s.logo_key) o.logo = base + imgUrl(s.logo_key);
  if (s.phone) o.telephone = s.phone;
  const same = [ch.facebook, ch.instagram].filter(Boolean);
  if (same.length) o.sameAs = same;
  return o;
}
// საძიებო აღწერა: მთელი წინადადებები, სანამ ზღვარს არ გადააჭარბებს
function sentences(text, max) {
  const parts = String(text || '').match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) || [];
  let out = '';
  for (const p of parts) { if ((out + p).trim().length > max) break; out += p; }
  return out.trim() || truncate(text, max);
}
function crumbsLd(items) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) };
}

export async function homePage(env, url) {
  const [s, cats, featuredAll] = await Promise.all([getSettings(env), getCategories(env), listPublished(env, { featuredOnly: true, limit: 24 })]);
  const base = origin(env, url);
  // პირველი ეკრანი ეთმობა ერთ გამორჩეულ ნამუშევარს („შერჩეული პროექტების“ პირველი), შემდეგ — სამი პროექტი საერთო ხედით და დეტალით
  let featured = featuredAll.filter((p) => p.cover_sm || p.cover_lg);
  if (featured.length < 4) {
    const extra = (await listPublished(env, { limit: 8 })).filter((p) => (p.cover_sm || p.cover_lg) && !featured.some((f) => f.id === p.id));
    featured = featured.concat(extra).slice(0, 4);
  }
  const heroP = featured[0] || null;
  const showcase = featured.slice(1, 4);
  const ch = channels(s);
  const kicker = s.hero_kicker || '';
  const title = s.hero_title || 'ავეჯი შეკვეთით, თქვენი ზომებით';
  const lead = s.hero_lead || '';

  let heroImg = '';
  if (heroP) {
    const v = photoSet(coverOf(heroP));
    heroImg = `<img src="${esc(imgUrl(v.md))}" srcset="${esc(v.srcset)}" sizes="(min-width: 900px) 58vw, ${PHONE_CAP}" alt="${esc(heroP.cover_alt || heroP.title)}" ${v.w ? `width="${v.w}" height="${v.h}"` : ''} fetchpriority="high" decoding="async" style="object-position:${esc(focusOf(heroP.cover_focus))}">`;
  }
  const secondary = ch.whatsapp
    ? `<a class="text-link hero2-wa" href="${esc(waLink(ch, GENERAL_TEXT))}" target="_blank" rel="noopener">${ICONS.whatsapp}<span>მოგვწერეთ WhatsApp-ზე</span></a>`
    : `<a class="text-link hero2-wa" href="/contact">დაგვიკავშირდით</a>`;
  const hero = `
  <section class="hero2${heroP ? '' : ' hero2-plain'}" aria-labelledby="hero-h">
    <div class="hero2-text">
      ${kicker ? `<p class="cover-kicker">${esc(kicker)}</p>` : ''}
      <h1 id="hero-h">${esc(title)}</h1>
      ${lead ? `<p class="hero2-lead">${esc(lead)}</p>` : ''}
      <div class="hero2-actions">
        <a class="btn btn-ink" href="#projects">ნახეთ ნამუშევრები</a>
        ${secondary}
      </div>
    </div>
    ${heroP ? `<figure class="hero2-media" data-fab-avoid>
      <a class="hero2-photo" href="/projects/${esc(heroP.slug)}" data-vt tabindex="-1" aria-hidden="true" style="--ar:${heroP.cover_w && heroP.cover_h ? (heroP.cover_w / heroP.cover_h).toFixed(3) : '1.333'}">${heroImg}</a>
      <figcaption><a class="text-link" href="/projects/${esc(heroP.slug)}">${esc(heroP.title)}</a></figcaption>
    </figure>` : ''}
  </section>`;

  // „მსგავსი ავეჯი ჩემი ზომებით“: WhatsApp-ით ერთი შეხებით, მზა ტექსტით; სხვა შემთხვევაში — პანელი კოპირებით
  const askBtn = (p) => {
    const link = `${base}/projects/${p.slug}`;
    const text = similarText(p.title, link);
    if (ch.whatsapp) {
      return `<a class="btn btn-ink" href="${esc(waLink(ch, text))}" target="_blank" rel="noopener" aria-label="მსგავსი ავეჯი ჩემი ზომებით — WhatsApp-ში გახსნა">${ICONS.whatsapp}<span>მსგავსი ავეჯი ჩემი ზომებით</span></a>`;
    }
    const thumb = imgUrl(photoSet(coverOf(p)).xs);
    return `<button class="btn btn-ink" type="button" data-similar data-msg="${esc(text)}" data-title="${esc(p.title)}" data-url="${esc(link)}" data-thumb="${esc(thumb)}">მსგავსი ავეჯი ჩემი ზომებით</button>`;
  };

  const rows = showcase.map((p, i) => {
    const cv = coverOf(p);
    const v = photoSet(cv);
    const ar = v.w && v.h ? v.w / v.h : 0.75;
    const focus = focusOf(p.cover_focus);
    // დეტალი: მფლობელის არჩეული ახლო კადრი; თუ არ არის — მაღალი გარჩევადობის ყდის ფრაგმენტი ფოკუსთან; თუ ფოტო პატარაა — დეტალის გარეშე
    let detail = '';
    if (p.detail_lg || p.detail_sm) {
      const dv = photoSet({ key_sm: p.detail_sm, key_md: p.detail_md, key_lg: p.detail_lg, width: p.detail_w, height: p.detail_h });
      detail = `<a class="show-detail" href="/projects/${esc(p.slug)}" style="--ar:${dv.w && dv.h ? (dv.w / dv.h).toFixed(3) : '0.75'}" tabindex="-1" aria-hidden="true">
        <img src="${esc(imgUrl(dv.sm))}" srcset="${esc(dv.srcset)}" sizes="(min-width: 900px) 30vw, 1px" alt="" ${dv.w ? `width="${dv.w}" height="${dv.h}"` : ''} loading="lazy" decoding="async"></a>`;
    } else if (v.w >= 1400) {
      // ფრაგმენტი 3-ჯერ გადიდებულია: ჩარჩო ≈ 40vh სიგანისაა, ამიტომ ფოტოს საჭირო სიგანე ≈ 120vh.
      // srcset-ით ბრაუზერი ირჩევს იმავე md-ს, რომელიც გვერდით საერთო ხედშია (ერთი ჩამოტვირთვა), lg — მხოლოდ მაღალი სიმკვრივის ეკრანზე
      detail = `<a class="show-detail is-crop" href="/projects/${esc(p.slug)}" style="--ar:0.8;--focus:${esc(focus)}" tabindex="-1" aria-hidden="true">
        <img src="${esc(imgUrl(v.md))}" srcset="${esc(v.srcset)}" sizes="(min-width: 900px) min(120vh, 1200px), 1px" alt="" ${v.w ? `width="${v.w}" height="${v.h}"` : ''} loading="lazy" decoding="async"></a>`;
    }
    return `
    <article class="show${i % 2 ? ' is-flip' : ''}${detail ? '' : ' no-detail'}" aria-labelledby="show-${i}">
      <a class="show-main" href="/projects/${esc(p.slug)}" data-vt data-fab-avoid tabindex="-1" aria-hidden="true" style="--ar:${ar.toFixed(3)}">
        <img src="${esc(imgUrl(v.md))}" srcset="${esc(v.srcset)}" sizes="${detail ? '(min-width: 900px) 56vw' : '(min-width: 900px) 70vw'}, ${PHONE_CAP}" alt="${esc(p.cover_alt || p.title)}" ${v.w ? `width="${v.w}" height="${v.h}"` : ''} loading="lazy" decoding="async" style="object-position:${esc(focus)}">
      </a>
      <div class="show-side">
        ${detail}
        <div class="show-text" data-fab-avoid>
          <h3 id="show-${i}"><a href="/projects/${esc(p.slug)}">${esc(p.title)}</a></h3>
          <p class="show-meta">${p.category_name ? esc(p.category_name) : ''}${p.photo_count > 1 ? `<span>${p.photo_count} ფოტო</span>` : ''}</p>
          ${askBtn(p)}
          <a class="text-link show-more" href="/projects/${esc(p.slug)}">ნახეთ ყველა ფოტო</a>
        </div>
      </div>
    </article>`;
  }).join('');

  const showSection = rows ? `
  <section class="wrap shows" id="projects" aria-labelledby="shows-h">
    <div class="section-head"><h2 id="shows-h">შესრულებული ნამუშევრები</h2><a class="text-link" href="/projects">ყველა ნამუშევარი</a></div>
    ${rows}
  </section>` : '';

  // კატეგორიები ჟურნალის სარჩევივით: მარცხნივ სახელები, მარჯვნივ ერთი დიდი ფოტო
  const visibleCats = cats.filter((c) => c.count > 0);
  const catPhoto = (c) => (c.fallback_sm || c.fallback_lg ? { key_xs: c.fallback_xs, key_sm: c.fallback_sm, key_md: c.fallback_md, key_lg: c.fallback_lg, width: c.fallback_w, height: c.fallback_h } : null);
  const catImgs = visibleCats.map((c) => {
    if (c.image_key) return { src: imgUrl(c.image_key), srcset: '' };
    const ph = catPhoto(c);
    if (!ph) return null;
    const v = photoSet(ph);
    return { src: imgUrl(v.md), srcset: v.srcset, sm: imgUrl(v.xs) };
  });
  const firstCat = catImgs.find(Boolean);
  const TOC_SIZES = '(min-width: 900px) 46vw, 72px';
  const catSection = visibleCats.length ? `
  <section class="toc wrap" aria-labelledby="toc-h" data-toc>
    <div class="toc-list">
      <h2 id="toc-h">სხვა ნამუშევრები</h2>
      <ol>
        ${visibleCats.map((c, i) => {
          const im = catImgs[i];
          return `<li><a href="/category/${esc(c.slug)}" data-toc-i="${i}"${i === 0 ? ' class="is-on"' : ''}>
            ${im ? `<img class="toc-thumb" src="${esc(im.sm || im.src)}" alt="" width="72" height="90" loading="lazy" decoding="async">` : '<span class="toc-thumb"></span>'}
            <span class="toc-name">${esc(c.name)}</span>
            <span class="toc-count">${c.count} ნამუშევარი</span>
          </a></li>`;
        }).join('')}
      </ol>
      <a class="text-link" href="/projects">ყველა ნამუშევარი</a>
    </div>
    ${firstCat ? `<div class="toc-visual" aria-hidden="true"><span class="door is-on"><img src="${esc(firstCat.src)}" ${firstCat.srcset ? `srcset="${esc(firstCat.srcset)}" sizes="${TOC_SIZES}"` : ''} alt="" loading="lazy" decoding="async"></span></div>` : ''}
    <script type="application/json" id="toc-data">${JSON.stringify(catImgs).replace(/</g, '\\u003c')}</script>
  </section>` : '';

  const body = `${hero}${showSection}${catSection}${ctaBlock(s, ch)}${ch.whatsapp ? '' : similarSheet(ch)}`;
  return html(layout({
    s, url, base, title: '', docTitle: s.home_title || '', description: s.hero_text || lead || title, bodyClass: 'home',
    image: heroP ? { key: heroP.cover_lg, width: heroP.cover_w, height: heroP.cover_h, alt: heroP.cover_alt || heroP.title } : null, body,
    canonical: base + '/', jsonld: [orgLd(s, base, ch)],
  }));
}

function ctaBlock(s, ch) {
  return `
  <section class="cta-band">
    <div class="wrap cta-inner">
      <div>
        <h2>${esc(s.cta_title || 'გაქვთ იდეა ან ესკიზი?')}</h2>
        <p>${esc(s.cta_text || 'გამოგვიგზავნეთ ფოტო, ზომები ან ხელით დახატული ესკიზი — დეტალებს მიმოწერით შევათანხმებთ.')}</p>
      </div>
      <div class="channels channels-row">${channelButtons(ch) || '<a class="btn btn-ink" href="/contact">კონტაქტი</a>'}</div>
    </div>
  </section>`;
}

// ---------------- ყველა ნამუშევარი / კატეგორია ----------------
export async function projectsPage(env, url, categorySlug = null) {
  const [s, cats] = await Promise.all([getSettings(env), getCategories(env)]);
  const base = origin(env, url);
  let cat = null;
  if (categorySlug) {
    cat = cats.find((c) => c.slug === categorySlug);
    if (!cat) return notFound(env, url, s);
  }
  const projects = await listPublished(env, { categoryId: cat?.id });
  const total = cats.reduce((n, c) => n + (c.count || 0), 0);
  const filters = `
    <nav class="filters" aria-label="კატეგორიები">
      <a href="/projects" ${!cat ? 'class="is-on" aria-current="page"' : ''}>ყველა <small>${total}</small></a>
      ${cats.filter((c) => c.count > 0 || c.id === cat?.id).map((c) => `<a href="/category/${esc(c.slug)}" ${cat?.id === c.id ? 'class="is-on" aria-current="page"' : ''}>${esc(c.name)} <small>${c.count}</small></a>`).join('')}
    </nav>`;
  const heading = cat ? (cat.title || `${cat.name} შეკვეთით`) : 'ნამუშევრები';
  const intro = cat
    ? (cat.intro || `${cat.name}: ${projects.length} დასრულებული ნამუშევარი. ნახეთ ფოტოები და მოგვწერეთ მსგავსის თქვენი ზომებით დასამზადებლად.`)
    : `${total} დასრულებული ნამუშევარი: ${cats.filter((c) => c.count > 0).map((c) => c.name.toLowerCase()).join(', ')}. ნახეთ ფოტოები და მოგვწერეთ მსგავსის თქვენი ზომებით დასამზადებლად.`;
  const body = `
  <section class="wrap works-head">
    ${cat ? `<nav class="crumbs" aria-label="ნავიგაცია"><a href="/projects">ნამუშევრები</a><span aria-hidden="true">/</span><span aria-current="page">${esc(cat.name)}</span></nav>` : ''}
    <h1>${esc(heading)}</h1>
    <p class="works-intro">${esc(intro)}</p>
    ${filters}
  </section>
  <section class="wrap works-wrap" aria-label="ნამუშევრების სია">
    ${projects.length ? worksGrid(projects, 3) : '<p class="empty">ამ კატეგორიაში ჯერ ნამუშევარი არ დამატებულა. <a class="text-link" href="/projects">ყველა ნამუშევარი</a></p>'}
  </section>
  ${ctaBlock(s, channels(s))}`;
  const firstP = projects[0];
  const canonical = base + (cat ? `/category/${cat.slug}` : '/projects');
  return html(layout({
    s, url, base, title: cat ? heading : 'ნამუშევრები: ავეჯი შეკვეთით', body, canonical,
    description: sentences(intro, 170),
    image: firstP?.cover_lg ? { key: firstP.cover_lg, width: firstP.cover_w, height: firstP.cover_h, alt: firstP.cover_alt || firstP.title } : null,
    jsonld: cat ? [crumbsLd([['ნამუშევრები', base + '/projects'], [cat.name, canonical]])] : [],
  }));
}

// ---------------- ერთი ნამუშევარი ----------------
export async function projectPage(env, url, request, slug) {
  const s = await getSettings(env);
  const base = origin(env, url);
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
  const projectUrl = `${base}/projects/${p.slug}`;
  const altOf = (ph, i) => ph.alt || (photos.length > 1 ? `${p.title} — ხედი ${i + 1}` : p.title);

  const details = [
    ['მასალა', p.material], ['ფერი', p.color], ['ზომები', p.dimensions], ['დამატებითი დეტალები', p.details],
  ].filter(([, v]) => v && v.trim());

  // გალერეა: ტელეფონზე თითით გადასაფურცლი ჩარჩო (md), ქვემოთ პატარა მინიატურები (xs); დაჭერით — სრული ეკრანი (lg)
  const MAIN_SIZES = `(min-width: 1200px) 720px, (min-width: 960px) 58vw, (min-width: 760px) 92vw, ${PHONE_CAP}`;
  const gallery = photos.length ? `
    <section class="pg" data-gallery aria-label="ფოტოები">
      <div class="pg-stage" data-fab-avoid>
        <div class="pg-track" tabindex="0" aria-label="ფოტოები, გადაფურცლეთ">
          ${photos.map((ph, i) => {
            const v = photoSet(ph);
            const alt = altOf(ph, i);
            return `<a class="pg-slide" href="${esc(imgUrl(v.lg))}" data-index="${i}" data-srcset="${esc(v.srcset)}" data-src="${esc(imgUrl(v.md))}" data-w="${v.w}" data-h="${v.h}" aria-label="${esc(alt)} — გადიდება">
              ${img(ph, { sizes: MAIN_SIZES, alt, loading: i === 0 ? 'eager' : 'lazy', priority: i === 0, low: i > 0, fallback: 'md' })}
            </a>`;
          }).join('')}
        </div>
        ${photos.length > 1 ? `<button class="pg-nav pg-prev" type="button" aria-label="წინა ფოტო">‹</button><button class="pg-nav pg-next" type="button" aria-label="შემდეგი ფოტო">›</button>
        <div class="pg-count" aria-live="polite"><span data-cur>1</span> / ${photos.length}</div>` : ''}
        <button class="pg-zoom" type="button" aria-label="სრულ ეკრანზე გახსნა"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h6v2H6v4H4V4Zm10 0h6v6h-2V6h-4V4ZM4 14h2v4h4v2H4v-6Zm14 0h2v6h-6v-2h4v-4Z"/></svg></button>
      </div>
      ${photos.length > 1 ? `<div class="pg-thumbs" role="tablist" aria-label="ფოტოს არჩევა">
        ${photos.map((ph, i) => `<button type="button" class="pg-thumb${i === 0 ? ' is-active' : ''}" data-to="${i}" role="tab" aria-selected="${i === 0}" aria-label="ფოტო ${i + 1}">
          <img src="${esc(imgUrl(photoSet(ph).xs))}" alt="" loading="lazy" decoding="async" width="56" height="70"></button>`).join('')}
      </div>` : ''}
    </section>` : '';

  const text = similarText(p.title, projectUrl);
  const cta = ch.whatsapp
    ? `<a class="btn btn-primary btn-big btn-similar" href="${esc(`${ch.whatsapp}?text=${encodeURIComponent(text)}`)}" target="_blank" rel="noopener" aria-describedby="similar-hint">${ICONS.whatsapp}<span>მსგავსი ავეჯი ჩემი ზომებით</span></a>
      <p class="small muted" id="similar-hint">გაიხსნება WhatsApp — შეტყობინება ამ ნამუშევრის ბმულით უკვე შევსებული იქნება.</p>`
    : `<button class="btn btn-primary btn-big btn-similar" type="button" data-similar data-msg="${esc(text)}" data-title="${esc(p.title)}" data-url="${esc(projectUrl)}" data-thumb="${cover ? esc(imgUrl(photoSet(cover).xs)) : ''}">მსგავსი ავეჯი ჩემი ზომებით</button>`;

  const body = `
  ${preview ? `<div class="preview-bar">წინასწარი ნახვა — ეს პროექტი ${p.status === 'draft' ? 'შავ მონახაზშია და' : ''} სტუმრებისთვის არ ჩანს. <a href="/admin/#/projects/${p.id}">ადმინში დაბრუნება</a></div>` : ''}
  <article class="wrap project">
    <nav class="crumbs" aria-label="ნავიგაცია">
      <a href="/projects">ნამუშევრები</a>
      ${p.category_slug ? `<span aria-hidden="true">/</span><a href="/category/${esc(p.category_slug)}">${esc(p.category_name)}</a>` : ''}
    </nav>
    <div class="project-grid">
      <header class="project-head">
        <h1>${esc(p.title)}</h1>
      </header>
      ${gallery}
      <div class="project-aside">
        ${p.description ? `<p class="lead">${esc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
        <div class="project-cta" data-fab-avoid="all">
          ${cta}
          ${ch.phone ? `<a class="text-link" href="${esc(ch.phone)}">ან დაგვირეკეთ: ${esc(ch.phoneLabel)}</a>` : ''}
        </div>
        <p class="muted small">ფასი, ზომები და ვადა ინდივიდუალურად თანხმდება.</p>
        ${details.length ? `<dl class="details">${details.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v).replace(/\n/g, '<br>')}</dd></div>`).join('')}</dl>` : ''}
      </div>
    </div>
  </article>
  ${related.length ? `
  <section class="section wrap">
    <div class="section-head"><h2>სხვა ნამუშევრები${p.category_name ? ` — ${esc(p.category_name)}` : ''}</h2>
    ${p.category_slug ? `<a class="text-link" href="/category/${esc(p.category_slug)}">ყველა</a>` : ''}</div>
    ${worksGrid(related)}
  </section>` : ''}
  ${ch.whatsapp ? '' : similarSheet(ch)}
  ${lightbox()}`;

  const fallbackDesc = `${p.title}${p.category_name ? ` — ${p.category_name.toLowerCase()} შეკვეთით` : ''}. დაათვალიერეთ დასრულებული ნამუშევარი და მოგვწერეთ მსგავსის თქვენი ზომებით დასამზადებლად.`;
  const crumbs = [['ნამუშევრები', base + '/projects']];
  if (p.category_slug) crumbs.push([p.category_name, `${base}/category/${p.category_slug}`]);
  crumbs.push([p.title, projectUrl]);
  return html(layout({
    s, url, base, title: p.title, body, ogType: 'article', noindex: preview, canonical: projectUrl,
    description: truncate(p.meta_description || p.description || fallbackDesc, 200),
    image: cover ? { key: cover.key_lg, width: cover.width, height: cover.height, alt: altOf(cover, 0) } : null,
    jsonld: preview ? [] : [crumbsLd(crumbs)],
  }), 200, preview ? { 'cache-control': 'private, no-store' } : {});
}

function similarSheet(ch) {
  return `
  <div class="sheet" id="similar-sheet" hidden>
    <div class="sheet-backdrop" data-close></div>
    <div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="similar-h">
      <button class="icon-btn sheet-close" type="button" data-close aria-label="დახურვა">${ICONS.close}</button>
      <h2 id="similar-h">მსგავსი ავეჯი ჩემი ზომებით</h2>
      <div class="sheet-project"><img alt="" width="64" height="80" hidden><div><span class="small muted">არჩეული ნამუშევარი</span><strong></strong></div></div>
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
  if (ch.whatsapp) rows.push(`<div class="c-row"><span class="c-label">WhatsApp</span><span class="c-value">${esc(s.whatsapp)}</span><a class="btn btn-wa" href="${esc(ch.whatsapp)}?text=${encodeURIComponent(GENERAL_TEXT)}" target="_blank" rel="noopener">${ICONS.whatsapp} მოგვწერეთ</a></div>`);
  if (ch.messenger) rows.push(`<div class="c-row"><span class="c-label">Messenger</span><span class="c-value"></span><a class="btn btn-ghost" href="${esc(ch.messenger)}" target="_blank" rel="noopener">${ICONS.messenger} გახსნა</a></div>`);
  if (ch.facebook) rows.push(`<div class="c-row"><span class="c-label">Facebook</span><span class="c-value">ჩვენი გვერდი</span><a class="btn btn-ghost" href="${esc(ch.facebook)}" target="_blank" rel="noopener">${ICONS.facebook} გახსნა</a></div>`);
  if (ch.instagram) rows.push(`<div class="c-row"><span class="c-label">Instagram</span><span class="c-value"></span><a class="btn btn-ghost" href="${esc(ch.instagram)}" target="_blank" rel="noopener">${ICONS.instagram} გახსნა</a></div>`);
  if (s.service_area) rows.push(`<div class="c-row"><span class="c-label">მომსახურების ზონა</span><span class="c-value">${esc(s.service_area)}</span></div>`);
  if (s.work_hours) rows.push(`<div class="c-row"><span class="c-label">სამუშაო საათები</span><span class="c-value">${esc(s.work_hours).replace(/\n/g, '<br>')}</span></div>`);
  const body = `
  <section class="wrap page-head">
    <h1>კონტაქტი</h1>
    <p class="muted">შეკვეთის დეტალებს — ზომებს, მასალას, ფასსა და ვადას — მიმოწერით ან ტელეფონით შევათანხმებთ.</p>
    <p class="contact-hint">თუ ზომები გაქვთ, მოგვწერეთ მიახლოებითი სიგანე და სიმაღლე. შეგიძლიათ სივრცის ფოტო ან ესკიზიც გამოგვიგზავნოთ.</p>
  </section>
  <section class="wrap contact-list">${rows.join('') || '<p class="empty">საკონტაქტო ინფორმაცია მალე დაემატება.</p>'}</section>`;
  return html(layout({ s, url, base: origin(env, url), title: 'კონტაქტი', body,
    description: 'დაგვიკავშირდით WhatsApp-ით ან ტელეფონით. მოგვწერეთ სივრცის მიახლოებითი ზომები, გამოგვიგზავნეთ ფოტო ან ესკიზი და შეკვეთის დეტალებს ერთად შევათანხმებთ.' }));
}

export async function notFound(env, url, s = null) {
  s = s || (await getSettings(env));
  const body = `<section class="wrap page-head nf"><h1>გვერდი ვერ მოიძებნა</h1>
    <p class="muted">შესაძლოა ბმული შეიცვალა ან ნამუშევარი წაიშალა.</p>
    <p><a class="btn btn-primary" href="/projects">ყველა ნამუშევარი</a></p></section>`;
  const r = html(layout({ s, url, base: origin(env, url), title: 'ვერ მოიძებნა', body, noindex: true }), 404);
  return r;
}

export async function sitemap(env, url) {
  const base = origin(env, url);
  const [cats, projects] = await Promise.all([getCategories(env), listPublished(env, { limit: 5000 })]);
  const day = (t) => (t ? String(t).slice(0, 10) : '');
  const urls = [['/'], ['/projects'], ['/contact'], ...cats.filter((c) => c.count).map((c) => [`/category/${c.slug}`]), ...projects.map((p) => [`/projects/${p.slug}`, day(p.updated_at)])];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(([u, d]) => `<url><loc>${esc(base + u)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('')}</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
