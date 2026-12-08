// საჯარო საიტის მცირე სკრიპტი: მცურავი ღილაკი, „მსგავსი ავეჯი მინდა“, სრულეკრანიანი გალერეა
(function () {
  'use strict';
  var SITE = window.SITE || {};
  var body = document.body;

  // ---------- მცურავი „მოგვწერეთ“ ----------
  var fab = document.querySelector('[data-fab]');
  var fabBtn = fab && fab.querySelector('.fab-btn');
  var fabPanel = fab && fab.querySelector('.fab-panel');
  function setFab(open) {
    if (!fab) return;
    fabPanel.hidden = !open;
    fabBtn.setAttribute('aria-expanded', String(open));
  }
  if (fab) {
    fabBtn.addEventListener('click', function () { setFab(fabPanel.hidden); });
    document.addEventListener('click', function (e) { if (!fab.contains(e.target) && !e.target.closest('[data-open-fab]')) setFab(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setFab(false); });
  }
  document.querySelectorAll('[data-open-fab]').forEach(function (a) {
    if (!fab) return;
    a.addEventListener('click', function (e) {
      e.preventDefault();
      setFab(true);
      var first = fabPanel.querySelector('a,button');
      if (first) first.focus();
    });
  });

  // მობილურზე ღილაკი იმალება, როცა გალერეა ან მოქმედების ღილაკი ეკრანზეა — რომ ფოტოები არ დაფაროს
  if (fab && 'IntersectionObserver' in window) {
    var avoid = document.querySelectorAll('[data-fab-avoid]');
    var visible = new Set();
    var mq = window.matchMedia('(max-width: 760px)');
    var update = function () {
      var any = false;
      visible.forEach(function (el) { if (mq.matches || el.getAttribute('data-fab-avoid') === 'all') any = true; });
      var hide = any && fabPanel.hidden;
      fab.classList.toggle('is-hidden', hide);
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        // მხოლოდ მაშინ, როცა ელემენტი ეკრანის ქვედა ნაწილს ფარავს
        if (en.isIntersecting && en.intersectionRect.bottom > window.innerHeight - 90) visible.add(en.target);
        else visible.delete(en.target);
      });
      update();
    }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
    avoid.forEach(function (el) { io.observe(el); });
    if (mq.addEventListener) mq.addEventListener('change', update);
  }

  // ---------- „მსგავსი ავეჯი ჩემი ზომებით“ ----------
  var sheet = document.getElementById('similar-sheet');
  var lastFocus = null;
  function openSheet(btn) {
    var text = btn.dataset.msg || ('გამარჯობა! მომეწონა თქვენი ნამუშევარი „' + btn.dataset.title + '“. მაინტერესებს მსგავსი ავეჯის დამზადება ჩემი ზომებით. ' + btn.dataset.url);
    var ta = sheet.querySelector('textarea');
    ta.value = text;
    var sp = sheet.querySelector('.sheet-project');
    if (sp) {
      var im = sp.querySelector('img');
      if (btn.dataset.thumb) { im.src = btn.dataset.thumb; im.hidden = false; } else im.hidden = true;
      sp.querySelector('strong').textContent = btn.dataset.title;
    }
    sheet.querySelector('.copied').textContent = '';
    lastFocus = btn;
    sheet.hidden = false;
    body.classList.add('sheet-open');
    ta.focus();
  }
  function closeSheet() {
    sheet.hidden = true;
    body.classList.remove('sheet-open');
    if (lastFocus) lastFocus.focus();
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
    return Promise.resolve();
  }
  if (sheet) {
    document.querySelectorAll('[data-similar]').forEach(function (b) { b.addEventListener('click', function () { openSheet(b); }); });
    sheet.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeSheet); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
    sheet.querySelectorAll('[data-send]').forEach(function (b) {
      b.addEventListener('click', function () {
        var text = sheet.querySelector('textarea').value.trim();
        var kind = b.dataset.send;
        var status = sheet.querySelector('.copied');
        if (kind === 'whatsapp') {
          window.open(SITE.whatsapp + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
          return;
        }
        // Messenger და Facebook ტექსტის წინასწარ ჩასმას არ იძლევა — ვაკოპირებთ, შემდეგ ვხსნით
        var target = kind === 'messenger' ? SITE.messenger : kind === 'facebook' ? SITE.facebook : '';
        var win = target ? window.open('about:blank', '_blank') : null;
        copy(text).then(function () {
          status.textContent = target ? 'ტექსტი დაკოპირდა — ჩასვით შეტყობინებაში.' : 'ტექსტი დაკოპირდა.';
        }, function () {
          status.textContent = 'კოპირება ვერ მოხერხდა — მონიშნეთ ტექსტი ხელით.';
        }).then(function () {
          if (win) { win.opener = null; win.location.href = target; }
        });
      });
    });
  }

  // ---------- პროექტის გალერეა (გადასაფურცლი ჩარჩო + მინიატურები) ----------
  var pg = document.querySelector('[data-gallery]');
  var lb = document.getElementById('lightbox');
  if (pg) {
    var track = pg.querySelector('.pg-track');
    var slides = Array.prototype.slice.call(pg.querySelectorAll('.pg-slide'));
    var thumbs = Array.prototype.slice.call(pg.querySelectorAll('.pg-thumb'));
    var cur = pg.querySelector('[data-cur]');
    var current = 0;
    function setActive(i) {
      current = i;
      if (cur) cur.textContent = String(i + 1);
      thumbs.forEach(function (t, k) {
        var on = k === i;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        if (on && t.scrollIntoView && t.parentNode.scrollWidth > t.parentNode.clientWidth) {
          t.parentNode.scrollTo({ left: t.offsetLeft - t.parentNode.clientWidth / 2 + t.clientWidth / 2, behavior: 'smooth' });
        }
      });
      // მომდევნო ფოტო წინასწარ ჩაიტვირთოს
      var nx = slides[i + 1] && slides[i + 1].querySelector('img');
      if (nx && nx.loading === 'lazy') nx.loading = 'eager';
    }
    function goTo(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: slides[i].offsetLeft - track.offsetLeft, behavior: 'smooth' });
    }
    var raf = 0;
    track.addEventListener('scroll', function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        var i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (i !== current) setActive(i);
      });
    }, { passive: true });
    thumbs.forEach(function (t) { t.addEventListener('click', function () { goTo(Number(t.dataset.to)); }); });
    var prev = pg.querySelector('.pg-prev'), next = pg.querySelector('.pg-next');
    if (prev) prev.addEventListener('click', function () { goTo(current - 1); });
    if (next) next.addEventListener('click', function () { goTo(current + 1); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - 1); }
    });
    slides.forEach(function (a, i) { a.addEventListener('click', function (e) { e.preventDefault(); openLb(i); }); });
    var zoom = pg.querySelector('.pg-zoom');
    if (zoom) zoom.addEventListener('click', function () { openLb(current); });
  }

  // ---------- სრულეკრანიანი ხედი ----------
  // ტელეფონზე იტვირთება საშუალო ზომა, დიდ ეკრანზე — დიდი (srcset). მიმდინარე ფოტო ეკრანზე რჩება, სანამ შემდეგი მზად არ არის.
  var lbTrack, lbCount, lbIdx = 0, lbBuilt = false, lbOpener = null, lbWant = -1;
  function lbBuild() {
    if (lbBuilt) return;
    lbTrack = lb.querySelector('.lb-track');
    lbCount = lb.querySelector('.lb-count');
    slides.forEach(function (a) {
      var s = document.createElement('div');
      s.className = 'lb-slide';
      var im = document.createElement('img');
      im.alt = (a.querySelector('img') || {}).alt || '';
      im.decoding = 'async';
      im.sizes = '100vw';
      im.dataset.srcset = a.dataset.srcset || '';
      im.dataset.src = a.dataset.src || a.getAttribute('href');
      s.appendChild(im);
      lbTrack.appendChild(s);
    });
    lbBuilt = true;
  }
  function lbLoad(i) {
    var s = lbTrack.children[i];
    if (!s) return Promise.resolve();
    var im = s.querySelector('img');
    if (!im.getAttribute('src')) {
      if (im.dataset.srcset) im.srcset = im.dataset.srcset;
      im.src = im.dataset.src;
    }
    if (im.complete && im.naturalWidth) return Promise.resolve();
    return new Promise(function (res) {
      var done = function () { im.removeEventListener('load', done); im.removeEventListener('error', done); res(); };
      im.addEventListener('load', done); im.addEventListener('error', done);
      setTimeout(done, 8000);
    });
  }
  function lbMove(i, animate) {
    lbIdx = i;
    lbTrack.style.transition = animate === false ? 'none' : '';
    lbTrack.style.transform = 'translateX(' + (-i * 100) + '%)';
    lbCount.textContent = (i + 1) + ' / ' + slides.length;
    lb.classList.remove('is-loading');
    lbLoad(i + 1); if (i > 0) lbLoad(i - 1);
  }
  function lbShow(i, animate) {
    i = (i + slides.length) % slides.length;
    lbWant = i;
    var t = setTimeout(function () { if (lbWant === i) lb.classList.add('is-loading'); }, 150);
    lbLoad(i).then(function () {
      clearTimeout(t);
      if (lbWant === i) lbMove(i, animate);
    });
  }
  function openLb(i) {
    if (!lb) return;
    lbBuild();
    lbOpener = document.activeElement;
    lb.hidden = false;
    body.classList.add('lb-open');
    lbMove(i, false);
    lbShow(i, false);
    lb.querySelector('.lb-close').focus();
    if (history.pushState) history.pushState({ lb: true }, '');
  }
  function closeLb(fromPop) {
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    body.classList.remove('lb-open');
    lb.classList.remove('is-loading');
    if (pg && lbIdx !== current) { var tr = pg.querySelector('.pg-track'); tr.style.scrollBehavior = 'auto'; tr.scrollLeft = slides[lbIdx].offsetLeft - tr.offsetLeft; tr.style.scrollBehavior = ''; }
    if (lbOpener) lbOpener.focus();
    if (!fromPop && history.state && history.state.lb) history.back();
  }
  if (lb && pg) {
    lb.querySelector('.lb-close').addEventListener('click', function () { closeLb(); });
    lb.querySelector('.lb-prev').addEventListener('click', function () { lbShow(lbIdx - 1); });
    lb.querySelector('.lb-next').addEventListener('click', function () { lbShow(lbIdx + 1); });
    window.addEventListener('popstate', function () { closeLb(true); });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'ArrowRight') lbShow(lbIdx + 1);
      else if (e.key === 'ArrowLeft') lbShow(lbIdx - 1);
      else if (e.key === 'Escape') closeLb();
    });
    var sx = 0, sy = 0, dx = 0, dragging = false;
    lb.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; dragging = true;
      lbTrack.style.transition = 'none';
    }, { passive: true });
    lb.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      dx = e.touches[0].clientX - sx;
      var dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) return;
      lbTrack.style.transform = 'translateX(calc(' + (-lbIdx * 100) + '% + ' + dx + 'px))';
    }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (!dragging) return;
      dragging = false;
      var btn = e.target.closest && e.target.closest('.lb-btn');
      if (btn && Math.abs(dx) < 10) { e.preventDefault(); lbTrack.style.transition = ''; btn.click(); return; }
      lbTrack.style.transition = '';
      // გადასმისას მიმდინარე ფოტო თავის ადგილას ბრუნდება, სანამ შემდეგი ჩაიტვირთება
      lbTrack.style.transform = 'translateX(' + (-lbIdx * 100) + '%)';
      if (dx < -50) lbShow(lbIdx + 1);
      else if (dx > 50) lbShow(lbIdx - 1);
    });
    lb.addEventListener('click', function (e) { if (e.target.classList.contains('lb-slide')) closeLb(); });
  }

  // ================= გასრიალებული კარი =================
  // ერთი მოძრაობა მთელ საიტზე: ძველი კადრი ადგილზე რჩება, ახალი გვერდიდან შემოდის მის ზემოდან.
  // ახალი კადრი მოძრაობას მხოლოდ მაშინ იწყებს, როცა სურათი უკვე ჩატვირთული და გაშიფრულია.
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DOOR_MS = 500, DOOR_EASE = 'cubic-bezier(.22, .8, .24, 1)';

  function loadImg(o) {
    var im = new Image();
    im.decoding = 'async';
    im.alt = o.alt || '';
    if (o.w && o.h) { im.width = o.w; im.height = o.h; }
    if (o.srcset) { im.sizes = o.sizes || '100vw'; im.srcset = o.srcset; }
    im.src = o.src;
    return new Promise(function (res) {
      var t = setTimeout(function () { res(im); }, 10000);
      var ok = function () { clearTimeout(t); (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () { res(im); }); };
      if (im.complete && im.naturalWidth) ok();
      else { im.onload = ok; im.onerror = function () { clearTimeout(t); res(im); }; }
    });
  }

  function slideDoor(container, im, dir, focus) {
    var layer = document.createElement('span');
    layer.className = 'door';
    if (focus) layer.style.setProperty('--focus', focus);
    layer.appendChild(im);
    var olds = Array.prototype.slice.call(container.querySelectorAll('.door'));
    var cleanup = function () {
      layer.classList.remove('is-moving', 'from-left');
      layer.classList.add('is-on');
      olds.forEach(function (o) { o.remove(); });
    };
    if (reduceMotion.matches || !layer.animate) { container.appendChild(layer); cleanup(); return Promise.resolve(); }
    layer.classList.add('is-moving');
    if (dir < 0) layer.classList.add('from-left');
    layer.style.transform = 'translateX(' + (dir < 0 ? -100 : 100) + '%)';
    container.appendChild(layer);
    var a = layer.animate([{ transform: 'translateX(' + (dir < 0 ? -100 : 100) + '%)' }, { transform: 'translateX(0)' }], { duration: DOOR_MS, easing: DOOR_EASE, fill: 'forwards' });
    return a.finished.then(function () { layer.style.transform = ''; a.cancel(); cleanup(); }, cleanup);
  }

  // გადამრთველი: სწრაფი ზედიზედ დაჭერისას ბოლო არჩევანი იმარჯვებს; სურათი, წარწერა და ბმული ერთად იცვლება
  function makeSwapper(opts) {
    var shown = opts.start || 0, target = shown, busy = false, dirHint = 0;
    function run() {
      if (target === shown) { busy = false; return; }
      busy = true;
      var i = target;
      var dir = dirHint || (i > shown ? 1 : -1);
      loadImg(opts.image(i)).then(function (im) {
        if (target !== i) { run(); return; }
        dirHint = 0;
        opts.apply(i, dir);
        shown = i;
        slideDoor(opts.container, im, dir, opts.image(i).focus).then(function () { run(); });
      });
    }
    return {
      go: function (i, dir) {
        var n = opts.count;
        i = ((i % n) + n) % n;
        target = i;
        dirHint = dir || 0;
        if (opts.pressed) opts.pressed(i);
        if (!busy) run();
      },
      get shown() { return shown; },
      get target() { return target; },
    };
  }

  // ================= მთავარი გვერდის გარეკანი =================
  var cover = document.querySelector('[data-cover]');
  var coverDataEl = document.getElementById('cover-data');
  if (cover && coverDataEl) {
    var slides = JSON.parse(coverDataEl.textContent);
    var frame = cover.querySelector('[data-cover-link]');
    var cap = cover.querySelector('[data-cover-caption]');
    var cta = cover.querySelector('[data-cover-cta]');
    var detail = cover.querySelector('[data-cover-detail]');
    var btns = Array.prototype.slice.call(cover.querySelectorAll('.cover-switch button'));
    var COVER_SIZES = '(min-width: 900px) 560px, 100vw';
    var detailOn = function () { return detail && getComputedStyle(detail).display !== 'none'; };
    var href = function (i) { return '/projects/' + encodeURIComponent(slides[i].slug); };
    var fillDetail = function (i, dir) {
      if (!detailOn()) return;
      loadImg({ src: slides[i].lg, alt: '' }).then(function (im) {
        if (sw && sw.shown !== i) return;
        slideDoor(detail, im, dir || 1, slides[i].focus);
      });
    };
    var sw = makeSwapper({
      count: slides.length,
      container: frame,
      image: function (i) { var s = slides[i]; return { src: s.src, srcset: s.srcset, sizes: COVER_SIZES, alt: s.title, focus: s.focus, w: s.w, h: s.h }; },
      pressed: function (i) { btns.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === i)); }); },
      apply: function (i, dir) {
        var s = slides[i];
        frame.href = href(i);
        frame.setAttribute('aria-label', s.title + ' — პროექტის გახსნა');
        cta.href = href(i);
        var a = document.createElement('a');
        a.href = href(i);
        var t = document.createElement('span'); t.className = 'cover-title'; t.textContent = s.title; a.appendChild(t);
        if (s.cat) { var c = document.createElement('span'); c.className = 'cover-cat'; c.textContent = s.cat; a.appendChild(c); }
        cap.replaceChildren(a);
        if (!reduceMotion.matches) { cap.classList.remove('is-swapping'); void cap.offsetWidth; cap.classList.add('is-swapping'); }
        setTimeout(function () { fillDetail(i, dir); }, 60);
      },
    });

    btns.forEach(function (b, k) {
      b.addEventListener('click', function () { sw.go(k, k > sw.target ? 1 : -1); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        var n = (k + d + btns.length) % btns.length;
        btns[n].focus();
        sw.go(n, d);
      });
    });
    frame.addEventListener('keydown', function (e) {
      if (slides.length < 2) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); sw.go(sw.target + 1, 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); sw.go(sw.target - 1, -1); }
    });

    // ჰორიზონტალური swipe ტელეფონზე; ვერტიკალური სქროლი თავისუფალია (touch-action: pan-y)
    var sx = 0, sy = 0, st = 0, swiped = false, tracking = false;
    frame.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      tracking = true; swiped = false; sx = e.clientX; sy = e.clientY; st = Date.now();
    });
    frame.addEventListener('pointercancel', function () { tracking = false; });
    frame.addEventListener('pointerup', function (e) {
      if (!tracking) return;
      tracking = false;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (slides.length > 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3 && Date.now() - st < 900) {
        swiped = true;
        sw.go(sw.target + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      }
    });
    // swipe-ის შემდეგ ბმული არ გაიხსნას; ჩვეულებრივი შეხება კი ზუსტად ნაჩვენებ პროექტს ხსნის
    frame.addEventListener('click', function (e) {
      if (swiped) { e.preventDefault(); swiped = false; return; }
      if (sw.target !== sw.shown) { e.preventDefault(); }
    }, true);
    frame.addEventListener('dragstart', function (e) { e.preventDefault(); });

    // დიდი დეტალი და მომდევნო კადრი იტვირთება მხოლოდ მთავარი ფოტოს შემდეგ
    var afterLoad = function () {
      var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 300); };
      idle(function () {
        fillDetail(sw.shown, 1);
        if (slides.length > 1) loadImg({ src: slides[1].src, srcset: slides[1].srcset, sizes: COVER_SIZES });
      });
    };
    if (document.readyState === 'complete') afterLoad(); else window.addEventListener('load', afterLoad);
  }

  // ================= კატეგორიების სარჩევი =================
  var toc = document.querySelector('[data-toc]');
  var tocDataEl = document.getElementById('toc-data');
  var tocVisual = toc && toc.querySelector('.toc-visual');
  if (toc && tocDataEl && tocVisual) {
    var tocImgs = JSON.parse(tocDataEl.textContent);
    var links = Array.prototype.slice.call(toc.querySelectorAll('[data-toc-i]'));
    var first = tocImgs.findIndex(function (x) { return !!x; });
    var tsw = makeSwapper({
      count: tocImgs.length, start: first < 0 ? 0 : first,
      container: tocVisual,
      image: function (i) { var x = tocImgs[i]; return { src: x.src, srcset: x.srcset, sizes: '(min-width: 900px) 46vw, 72px' }; },
      pressed: function (i) { links.forEach(function (l, k) { l.classList.toggle('is-on', k === i); }); },
      apply: function () {},
    });
    var wide = window.matchMedia('(min-width: 900px)');
    links.forEach(function (l, k) {
      var on = function () { if (wide.matches && tocImgs[k]) tsw.go(k, k > tsw.target ? 1 : -1); };
      l.addEventListener('mouseenter', on);
      l.addEventListener('focus', on);
    });
  }

  // ================= ბარათიდან პროექტზე: ყდა რბილად გადადის გალერეის პირველ ფოტოში =================
  function clearVT() {
    document.querySelectorAll('[style*="view-transition-name"]').forEach(function (el) { el.style.viewTransitionName = ''; });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-vt]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    clearVT();
    var doors = a.querySelectorAll('img');
    var im = doors[doors.length - 1];
    if (im) im.style.viewTransitionName = 'work-cover';
  });
  window.addEventListener('pageshow', clearVT);

  // ჰედერის ქვედა ხაზი მხოლოდ სქროლისას
  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  // აქტიური მენიუს პუნქტი
  document.querySelectorAll('.nav a').forEach(function (a) {
    var p = location.pathname;
    var h = a.getAttribute('href');
    if (p === h || (h === '/projects' && (p.indexOf('/projects') === 0 || p.indexOf('/category/') === 0))) a.setAttribute('aria-current', 'page');
  });
})();
