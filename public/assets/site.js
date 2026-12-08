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
      var hide = mq.matches && visible.size > 0 && fabPanel.hidden;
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

  // ---------- „მსგავსი ავეჯი მინდა“ ----------
  var sheet = document.getElementById('similar-sheet');
  var lastFocus = null;
  function openSheet(btn) {
    var text = 'გამარჯობა, მომეწონა პროექტი ' + btn.dataset.title + '. მაინტერესებს მსგავსი ავეჯის დამზადება. ' + btn.dataset.url;
    var ta = sheet.querySelector('textarea');
    ta.value = text;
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
})();
