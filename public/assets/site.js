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

  // ---------- სრულეკრანიანი გალერეა ----------
  var gallery = document.querySelector('[data-gallery]');
  var lb = document.getElementById('lightbox');
  if (gallery && lb) {
    var items = Array.prototype.slice.call(gallery.querySelectorAll('.g-item'));
    var track = lb.querySelector('.lb-track');
    var counter = lb.querySelector('.lb-count');
    var idx = 0;
    var built = false;
    var opener = null;
    function build() {
      if (built) return;
      items.forEach(function (a, i) {
        var s = document.createElement('div');
        s.className = 'lb-slide';
        var img = document.createElement('img');
        img.alt = (a.querySelector('img') || {}).alt || '';
        img.dataset.src = a.getAttribute('href');
        img.decoding = 'async';
        s.appendChild(img);
        track.appendChild(s);
      });
      built = true;
    }
    function load(i) {
      var s = track.children[i];
      if (!s) return;
      var img = s.querySelector('img');
      if (!img.src) img.src = img.dataset.src;
    }
    function show(i, animate) {
      idx = (i + items.length) % items.length;
      track.style.transition = animate === false ? 'none' : '';
      track.style.transform = 'translateX(' + (-idx * 100) + '%)';
      counter.textContent = (idx + 1) + ' / ' + items.length;
      load(idx); load(idx + 1); load(idx - 1);
    }
    function open(i) {
      build();
      opener = document.activeElement;
      lb.hidden = false;
      body.classList.add('lb-open');
      show(i, false);
      lb.querySelector('.lb-close').focus();
      if (history.pushState) history.pushState({ lb: true }, '');
    }
    function close(fromPop) {
      if (lb.hidden) return;
      lb.hidden = true;
      body.classList.remove('lb-open');
      if (opener) opener.focus();
      if (!fromPop && history.state && history.state.lb) history.back();
    }
    items.forEach(function (a, i) {
      a.addEventListener('click', function (e) { e.preventDefault(); open(i); });
    });
    lb.querySelector('.lb-close').addEventListener('click', function () { close(); });
    lb.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
    lb.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
    window.addEventListener('popstate', function () { close(true); });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'ArrowRight') show(idx + 1);
      else if (e.key === 'ArrowLeft') show(idx - 1);
      else if (e.key === 'Escape') close();
    });
    // თითის გადასმა
    var startX = 0, startY = 0, dx = 0, dragging = false;
    lb.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; dx = 0; dragging = true;
      track.style.transition = 'none';
    }, { passive: true });
    lb.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      dx = e.touches[0].clientX - startX;
      var dy = e.touches[0].clientY - startY;
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) return;
      track.style.transform = 'translateX(calc(' + (-idx * 100) + '% + ' + dx + 'px))';
    }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (!dragging) return;
      dragging = false;
      // ღილაკზე შეხება ვამუშავებთ პირდაპირ — სწრაფი გადასმის შემდეგ ბრაუზერი click-ს ზოგჯერ აღარ აგზავნის
      var btn = e.target.closest && e.target.closest('.lb-btn');
      if (btn && Math.abs(dx) < 10) { e.preventDefault(); track.style.transition = ''; btn.click(); return; }
      track.style.transition = '';
      if (dx < -50) show(idx + 1);
      else if (dx > 50) show(idx - 1);
      else show(idx);
    });
    lb.addEventListener('click', function (e) { if (e.target.classList.contains('lb-slide')) close(); });
  }
})();
