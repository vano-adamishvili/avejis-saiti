// ადმინის პანელი — მარტივი, ჩარჩოების გარეშე. ყველა ცვლილება სერვერზე მოწმდება.
(function () {
  'use strict';
  var app = document.getElementById('app');
  var state = { me: null, categories: [], settings: {} };

  // ---------- დამხმარეები ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function img(key) { return key ? '/img/' + key : ''; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var toastTimer;
  function toast(msg, isErr) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, isErr ? 5000 : 2500);
  }

  function api(method, path, body) {
    var opts = { method: method, headers: { 'x-admin': '1' }, credentials: 'same-origin' };
    if (body !== undefined) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch('/api' + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && path !== '/login') { state.me = null; renderLogin(); throw new Error('საჭიროა ხელახლა შესვლა'); }
        if (!r.ok) throw new Error(data.error || 'შეცდომა (' + r.status + ')');
        return data;
      });
    }, function () { throw new Error('ინტერნეტთან კავშირი ვერ დამყარდა. სცადეთ თავიდან.'); });
  }

  // XHR — ატვირთვის პროგრესის საჩვენებლად
  function upload(method, path, form, onProgress) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, '/api' + path);
      x.setRequestHeader('x-admin', '1');
      x.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = function () {
        var data = {};
        try { data = JSON.parse(x.responseText); } catch (e) {}
        if (x.status >= 200 && x.status < 300) resolve(data);
        else reject(new Error(data.error || (x.status === 413 ? 'ფაილი ძალიან დიდია' : 'სერვერმა ფოტო ვერ მიიღო (' + x.status + ')')));
      };
      x.onerror = function () { reject(new Error('კავშირი გაწყდა. სცადეთ თავიდან.')); };
      x.ontimeout = function () { reject(new Error('ატვირთვას ძალიან დიდი დრო დასჭირდა.')); };
      x.timeout = 180000;
      x.send(form);
    });
  }

  // ფოტოს შემცირება ბრაუზერში: დიდი (გადიდებისთვის) და პატარა (ბადისთვის) ვერსიები
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return decodeViaImg(file); });
    }
    return decodeViaImg(file);
  }
  function decodeViaImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('ფოტოს ფორმატი ვერ წავიკითხე. გამოიყენეთ JPG ან PNG (iPhone-ზე: პარამეტრები → კამერა → ფორმატი → „ყველაზე თავსებადი“).')); };
      im.src = url;
    });
  }
  // byWidth: true — ზღვარი სიგანეზე (მინიატურა/საშუალო), სხვა შემთხვევაში — გრძელ გვერდზე
  function resize(source, maxSide, quality, byWidth) {
    var w = source.width, h = source.height;
    var scale = Math.min(1, maxSide / (byWidth ? w : Math.max(w, h)));
    var cw = Math.round(w * scale), ch = Math.round(h * scale);
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, cw, ch);
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { b ? resolve({ blob: b, width: cw, height: ch }) : reject(new Error('ფოტოს დამუშავება ვერ მოხერხდა')); }, 'image/jpeg', quality);
    });
  }
  function preparePhoto(file) {
    if (file.type && !/^image\//.test(file.type)) return Promise.reject(new Error('ეს ფაილი ფოტო არ არის'));
    return decode(file).then(function (src) {
      // lg — გადიდებისთვის, md — პროექტის გვერდი/ტელეფონი, sm — ბარათები და მინიატურები
      // xs — გალერეის პატარა მინიატურები და სარჩევი
      return Promise.all([resize(src, 2000, 0.85), resize(src, 1080, 0.8, true), resize(src, 640, 0.7, true), resize(src, 320, 0.7, true)]);
    }).then(function (r) {
      var fd = new FormData();
      fd.append('lg', r[0].blob, 'lg.jpg');
      fd.append('md', r[1].blob, 'md.jpg');
      fd.append('sm', r[2].blob, 'sm.jpg');
      fd.append('xs', r[3].blob, 'xs.jpg');
      fd.append('width', r[0].width);
      fd.append('height', r[0].height);
      return fd;
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
    return Promise.resolve();
  }

  // ---------- ჩარჩო ----------
  function shell(active, title, inner) {
    var tabs = [['projects', 'პროექტები'], ['categories', 'კატეგორიები'], ['settings', 'საიტის პარამეტრები']];
    app.innerHTML =
      '<header class="top"><div class="wrap top-inner"><span class="top-title">' + esc(title || state.settings.business_name || 'ადმინი') + '</span>' +
      '<a class="btn-link" href="/" target="_blank">საიტი ↗</a><button class="btn-link" id="logout">გასვლა</button></div>' +
      '<nav class="tabs">' + tabs.map(function (t) { return '<a href="#/' + t[0] + '" class="' + (active === t[0] ? 'active' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav></header>' +
      '<main class="wrap">' + inner + '</main>';
    $('#logout').onclick = function () { api('POST', '/logout', {}).finally(function () { state.me = null; renderLogin(); }); };
    window.scrollTo(0, 0);
  }

  function renderLogin(error) {
    app.innerHTML = '<div class="wrap login"><div class="card"><h1>ადმინისტრატორის შესვლა</h1>' +
      '<form id="login-form"><label for="u">მომხმარებელი</label><input id="u" type="text" autocomplete="username" autocapitalize="none" required>' +
      '<label for="p">პაროლი</label><input id="p" type="password" autocomplete="current-password" required>' +
      (error ? '<div class="err-box">' + esc(error) + '</div>' : '') +
      '<p></p><button class="btn btn-primary btn-big" type="submit">შესვლა</button></form></div></div>';
    $('#login-form').onsubmit = function (e) {
      e.preventDefault();
      var b = $('button[type=submit]'); b.disabled = true; b.textContent = 'მოწმდება…';
      api('POST', '/login', { username: $('#u').value, password: $('#p').value })
        .then(function () { return boot(); })
        .catch(function (err) { renderLogin(err.message); });
    };
  }

  // ---------- მარშრუტები ----------
  function route() {
    if (!state.me) return;
    currentHash = location.hash;
    var h = location.hash.replace(/^#/, '') || '/projects';
    var m;
    if (h === '/projects') return viewProjects();
    if (h === '/projects/new') return viewEditor(null);
    if ((m = h.match(/^\/projects\/(\d+)$/))) return viewEditor(Number(m[1]));
    if (h === '/categories') return viewCategories();
    if (h === '/settings') return viewSettings();
    location.hash = '#/projects';
  }
  var dirty = false, currentHash = location.hash, ignoreHash = false;
  window.addEventListener('hashchange', function () {
    if (ignoreHash) { ignoreHash = false; return; }
    if (dirty && !confirm('შეუნახავი ცვლილებები დაიკარგება. გავიდეთ?')) { ignoreHash = true; location.hash = currentHash; return; }
    dirty = false;
    route();
  });

  // ---------- პროექტების სია ----------
  function viewProjects() {
    shell('projects', '', '<p class="loading">იტვირთება…</p>');
    api('GET', '/projects').then(function (d) {
      var ps = d.projects;
      var featured = ps.filter(function (p) { return p.featured; }).sort(function (a, b) { return a.featured_sort - b.featured_sort; });
      var samples = ps.filter(function (p) { return p.is_sample; }).length;
      var html = '<a class="btn btn-primary btn-big" href="#/projects/new">＋ ახალი პროექტის დამატება</a><p></p>';
      html += '<section class="card"><h2>შერჩეული პროექტები მთავარ გვერდზე</h2>' +
        (featured.length ? '<p class="hint">თანმიმდევრობა შეცვალეთ ისრებით. დასამატებლად პროექტში მონიშნეთ „მთავარ გვერდზე ჩვენება“.</p><div class="feat-list">' +
          featured.map(function (p, i) {
            return '<div class="feat-item" data-id="' + p.id + '">' + (p.cover_sm ? '<img src="' + esc(img(p.cover_sm)) + '" alt="">' : '') +
              '<span class="t">' + esc(p.title) + (p.status !== 'published' ? ' <span class="badge badge-draft">მონახაზი</span>' : '') + '</span>' +
              '<button class="btn btn-sm" data-move="-1" ' + (i === 0 ? 'disabled' : '') + ' aria-label="ზემოთ">↑</button>' +
              '<button class="btn btn-sm" data-move="1" ' + (i === featured.length - 1 ? 'disabled' : '') + ' aria-label="ქვემოთ">↓</button>' +
              '<button class="btn btn-sm btn-danger" data-unfeature aria-label="მოხსნა">✕</button></div>';
          }).join('') + '</div>'
          : '<p class="hint">ჯერ არცერთი არ არის არჩეული. პროექტის რედაქტირებისას მონიშნეთ „მთავარ გვერდზე ჩვენება“.</p>') + '</section>';
      if (samples) {
        html += '<section class="card"><h2>საწყისი იმპორტი</h2><p class="hint">' + samples + ' პროექტი შექმნილია ატვირთული არქივის ფოტოებიდან. სათაურები და დაჯგუფება შეამოწმეთ; საჭიროების შემთხვევაში წაშალეთ ყველა ერთად.</p>' +
          '<button class="btn btn-danger" id="del-samples">ყველა საწყისი პროექტის წაშლა</button></section>';
      }
      html += '<h2>ყველა პროექტი (' + ps.length + ')</h2><div class="plist">' + (ps.length ? ps.map(function (p) {
        return '<a class="pitem" href="#/projects/' + p.id + '">' + (p.cover_sm ? '<img src="' + esc(img(p.cover_sm)) + '" alt="" loading="lazy">' : '<span class="noimg"></span>') +
          '<span class="meta"><span class="t">' + esc(p.title) + '</span><span class="s">' +
          (p.status === 'published' ? '<span class="badge badge-pub">გამოქვეყნებული</span>' : '<span class="badge badge-draft">შავი მონახაზი</span>') +
          (p.featured ? '<span class="badge badge-feat">მთავარზე</span>' : '') + (p.is_sample ? '<span class="badge badge-sample">საწყისი</span>' : '') +
          '<span>' + esc(p.category_name || 'კატეგორიის გარეშე') + ' · ' + p.photo_count + ' ფოტო</span></span></span></a>';
      }).join('') : '<p class="muted">პროექტები ჯერ არ არის.</p>') + '</div>';
      shell('projects', '', html);

      var ids = featured.map(function (p) { return p.id; });
      $$('.feat-item').forEach(function (el) {
        var id = Number(el.dataset.id);
        $$('[data-move]', el).forEach(function (b) {
          b.onclick = function () {
            var i = ids.indexOf(id), j = i + Number(b.dataset.move);
            ids.splice(i, 1); ids.splice(j, 0, id);
            api('PUT', '/featured', { ids: ids }).then(viewProjects).catch(function (e) { toast(e.message, true); });
          };
        });
        $('[data-unfeature]', el).onclick = function () {
          ids = ids.filter(function (x) { return x !== id; });
          api('PUT', '/featured', { ids: ids }).then(viewProjects).catch(function (e) { toast(e.message, true); });
        };
      });
      var ds = $('#del-samples');
      if (ds) ds.onclick = function () {
        if (!confirm('წაიშალოს ყველა საწყისი პროექტი და მათი ფოტოები? ამის დაბრუნება შეუძლებელია.')) return;
        ds.disabled = true;
        api('DELETE', '/samples').then(function (r) { toast('წაიშალა ' + r.deleted + ' პროექტი'); viewProjects(); }).catch(function (e) { toast(e.message, true); ds.disabled = false; });
      };
    }).catch(function (e) { shell('projects', '', '<div class="err-box">' + esc(e.message) + '</div>'); });
  }

  // ---------- პროექტის რედაქტორი ----------
  function viewEditor(id) {
    shell('projects', '', '<p class="loading">იტვირთება…</p>');
    var load = id ? api('GET', '/projects/' + id) : Promise.resolve({ project: null, photos: [] });
    Promise.all([load, api('GET', '/categories')]).then(function (res) {
      state.categories = res[1].categories;
      renderEditor(res[0]);
    }).catch(function (e) { shell('projects', '', '<div class="err-box">' + esc(e.message) + '</div>'); });
  }

  // გარეკანის ფოკუსი: მფლობელი ყდის ფოტოზე აჭერს იმ წერტილს, რომელიც ჭრისას აუცილებლად უნდა ჩანდეს
  function focusCard(p, photos) {
    var cover = photos.filter(function (ph) { return ph.id === p.cover_photo_id; })[0] || photos[0];
    var f = /^\d{1,3}% \d{1,3}%$/.test(p.cover_focus || '') ? p.cover_focus : '50% 50%';
    var xy = f.split(' ');
    return '<section class="card"><h2>ყდის ფოკუსი</h2>' +
      '<p class="hint">დააჭირეთ ფოტოზე იმ ადგილს, რომელიც მთავარ გვერდზე და ბარათებზე აუცილებლად უნდა ჩანდეს (მაგ., ორი მასალის შეერთება). ქვემოთ ჩანს, როგორ მოიჭრება ტელეფონსა და კომპიუტერზე. შეინახეთ ღილაკით „შენახვა“.</p>' +
      '<div class="focus-pick" id="focus-pick"><img src="' + esc(img(cover.key_md || cover.key_sm)) + '" alt="ყდის ფოტო"><span class="focus-dot" style="left:' + xy[0] + ';top:' + xy[1] + '"></span></div>' +
      '<div class="focus-prev"><div><img src="' + esc(img(cover.key_sm)) + '" alt="" style="aspect-ratio:4/5;object-position:' + f + '"><span class="hint">ტელეფონი</span></div>' +
      '<div><img src="' + esc(img(cover.key_sm)) + '" alt="" style="aspect-ratio:1/1;object-position:' + f + '"><span class="hint">პატარა ფოტო</span></div>' +
      '<div><img src="' + esc(img(cover.key_sm)) + '" alt="" style="aspect-ratio:1/2.6;object-position:' + f + '"><span class="hint">ვიწრო ჭრილი</span></div></div>' +
      '<input type="hidden" id="f-focus" value="' + f + '">' +
      '<button class="btn btn-sm" type="button" id="focus-reset">ცენტრში დაბრუნება</button></section>';
  }
  function bindFocus(onChange) {
    var box = $('#focus-pick');
    if (!box) return;
    function set(v) {
      $('#f-focus').value = v;
      var xy = v.split(' ');
      var dot = box.querySelector('.focus-dot');
      dot.style.left = xy[0]; dot.style.top = xy[1];
      Array.prototype.forEach.call(document.querySelectorAll('.focus-prev img'), function (im) { im.style.objectPosition = v; });
      onChange();
    }
    box.addEventListener('click', function (e) {
      var r = box.getBoundingClientRect();
      var x = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)));
      var y = Math.round(Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100)));
      set(x + '% ' + y + '%');
    });
    $('#focus-reset').addEventListener('click', function () { set('50% 50%'); });
  }

  function renderEditor(data, justPublished) {
    var p = data.project || { title: '', category_id: '', description: '', meta_description: '', material: '', color: '', dimensions: '', details: '', status: 'draft', featured: 0, slug: '' };
    var photos = data.photos || [];
    var isNew = !p.id;
    var url = p.slug ? location.origin + '/projects/' + p.slug : '';
    var opts = '<option value="">— აირჩიეთ —</option>' + state.categories.map(function (c) {
      return '<option value="' + c.id + '"' + (Number(p.category_id) === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var hasDetails = p.material || p.color || p.dimensions || p.details;

    var html = '<p><a href="#/projects">← პროექტები</a></p>' +
      (justPublished || (p.status === 'published' && url) ? publishedBox(url, justPublished) : '') +
      '<h1>' + (isNew ? 'ახალი პროექტი' : esc(p.title)) + ' ' + (isNew ? '' : p.status === 'published' ? '<span class="badge badge-pub">გამოქვეყნებული</span>' : '<span class="badge badge-draft">შავი მონახაზი</span>') + '</h1>' +
      '<section class="card"><form id="pform" autocomplete="off">' +
      '<label for="f-title">სათაური *</label><input id="f-title" type="text" maxlength="200" required value="' + esc(p.title) + '" placeholder="მაგ.: მუქი სამზარეულო კუნძულით">' +
      '<label for="f-cat">კატეგორია</label><select id="f-cat">' + opts + '</select>' +
      '<label for="f-desc">მოკლე აღწერა <span class="hint">(არასავალდებულო)</span></label><textarea id="f-desc" maxlength="5000">' + esc(p.description) + '</textarea>' +
      '<p class="hint">ჩანს გალერეის გვერდით. 2–3 წინადადება: რა არის, რა ფერისაა, რა დეტალებია. მასალა დაწერეთ მხოლოდ თუ ზუსტად იცით.</p>' +
      '<label for="f-meta">აღწერა Google-ისთვის <span class="hint">(არასავალდებულო, ≈150 სიმბოლო)</span></label><textarea id="f-meta" maxlength="300" rows="3">' + esc(p.meta_description || '') + '</textarea>' +
      '<p class="hint">ჩანს ძიების შედეგებში და გაზიარებისას. თუ ცარიელია, გამოიყენება მოკლე აღწერა.</p>' +
      '<details' + (hasDetails ? ' open' : '') + '><summary>დამატებითი დეტალები (მასალა, ფერი, ზომები)</summary>' +
      '<p class="hint">საიტზე გამოჩნდება მხოლოდ შევსებული ველები.</p>' +
      '<label for="f-mat">მასალა</label><input id="f-mat" type="text" value="' + esc(p.material) + '">' +
      '<label for="f-col">ფერი</label><input id="f-col" type="text" value="' + esc(p.color) + '">' +
      '<label for="f-dim">ზომები</label><input id="f-dim" type="text" value="' + esc(p.dimensions) + '">' +
      '<label for="f-det">სხვა დეტალები</label><textarea id="f-det">' + esc(p.details) + '</textarea></details>' +
      '<label class="check"><input type="checkbox" id="f-feat"' + (p.featured ? ' checked' : '') + '> მთავარ გვერდზე ჩვენება („შერჩეული პროექტები“: პირველი — პირველ ეკრანზე, შემდეგი სამი — „შესრულებულ პროექტებში“)</label>' +
      (isNew ? '' : '<details><summary>ბმულის მისამართი</summary><p class="hint">ბმული: ' + esc(location.origin) + '/projects/<b>' + esc(p.slug) + '</b>. სათაურის შეცვლა ბმულს არ ცვლის. თუ მისამართს მაინც შეცვლით, ძველი ბმულიც იმუშავებს.</p>' +
        '<input id="f-slug" type="text" value="' + esc(p.slug) + '" pattern="[a-z0-9]+(-[a-z0-9]+)*">' +
        (data.old_slugs && data.old_slugs.length ? '<p class="hint">ძველი ბმულები (გადამისამართდება): ' + data.old_slugs.map(esc).join(', ') + '</p>' : '') + '</details>') +
      '</form></section>' +
      '<section class="card"><h2>ფოტოები ' + (photos.length ? '(' + photos.length + ')' : '') + '</h2>' +
      '<label class="drop" for="f-files">📷 ფოტოების არჩევა<span class="hint">შეგიძლიათ ერთდროულად რამდენიმე აირჩიოთ ტელეფონის გალერეიდან</span><input id="f-files" type="file" accept="image/*" multiple></label>' +
      '<div class="uploads" id="uploads"></div>' +
      '<div class="photos" id="photos">' + photos.map(function (ph, i) {
        var cover = ph.id === p.cover_photo_id;
        return '<div class="ph' + (cover ? ' is-cover' : '') + '" data-id="' + ph.id + '"><img src="' + esc(img(ph.key_xs || ph.key_sm)) + '" alt="" loading="lazy">' +
          '<input type="text" class="ph-alt" data-alt-id="' + ph.id + '" maxlength="200" value="' + esc(ph.alt || '') + '" placeholder="რა ჩანს ფოტოზე?" aria-label="ფოტო ' + (i + 1) + '-ის აღწერა">' +
          (cover ? '<span class="cover-tag">ყდა</span>' : '') + '<span class="num">' + (i + 1) + '</span>' +
          '<div class="tools">' +
          (cover ? '<button class="btn" disabled>★ ყდაა</button>' : '<button class="btn" data-act="cover">☆ ყდად</button>') +
          (ph.id === p.detail_photo_id ? '<button class="btn" data-act="undetail" aria-pressed="true">✓ დეტალია</button>' : '<button class="btn" data-act="detail">დეტალად</button>') +
          '<button class="btn" data-act="replace">ჩანაცვლება</button>' +
          '<button class="btn" data-act="left" ' + (i === 0 ? 'disabled' : '') + ' aria-label="წინ გადატანა">← წინ</button>' +
          '<button class="btn" data-act="right" ' + (i === photos.length - 1 ? 'disabled' : '') + ' aria-label="უკან გადატანა">უკან →</button>' +
          '<button class="btn btn-danger" data-act="delete" style="grid-column:1/-1">წაშლა</button>' +
          '</div></div>';
      }).join('') + '</div>' +
      (photos.length ? '<p class="hint">ფოტოს ქვეშ ველში მოკლედ დაწერეთ, რა ჩანს (მაგ.: „კუნძული და ხისფერი ზედა კარადები ახლოდან“) — ეს ტექსტი Google-ს და უსინათლო სტუმრებს ეხმარება. ინახება ღილაკით „შენახვა“.</p><p class="hint">„ყდა“ — მთავარი ფოტო: ჩანს ბარათზე, პროექტის თავში და Facebook-ზე გაზიარებისას. „დეტალი“ — ახლო კადრი (მასალა, სახელური, შიდა თაროები), რომელიც მთავარ გვერდზე ყდის გვერდით ჩანს. თუ დეტალი არ არის არჩეული და ყდა მაღალი ხარისხისაა, ნაჩვენები იქნება ყდის გადიდებული ფრაგმენტი ფოკუსის წერტილთან.</p>' : '') +
      '</section>' +
      (photos.length ? focusCard(p, photos) : '') +
      (isNew ? '' : '<section class="card"><h2>პროექტის წაშლა</h2><button class="btn btn-danger" id="del">პროექტის წაშლა</button></section>') +
      '<div class="actionbar"><div class="wrap">' +
      '<button class="btn" id="save">' + (p.status === 'published' ? 'შენახვა' : 'შავი მონახაზი') + '</button>' +
      '<button class="btn" id="preview"' + (isNew ? ' disabled' : '') + '>წინასწარი ნახვა</button>' +
      (p.status === 'published' ? '<button class="btn" id="unpublish">დამალვა</button>' : '<button class="btn btn-ok" id="publish">გამოქვეყნება</button>') +
      '</div></div>';
    shell('projects', '', html);

    var form = $('#pform');
    form.addEventListener('input', function () { dirty = true; });
    var phBox = $('#photos');
    if (phBox) phBox.addEventListener('input', function (e) { if (e.target.classList.contains('ph-alt')) dirty = true; });
    bindFocus(function () { dirty = true; });

    function collect() {
      var b = {
        title: $('#f-title').value.trim(), category_id: $('#f-cat').value || null, description: $('#f-desc').value, meta_description: $('#f-meta').value,
        material: $('#f-mat').value, color: $('#f-col').value, dimensions: $('#f-dim').value, details: $('#f-det').value,
        featured: $('#f-feat').checked,
      };
      var fz = $('#f-focus');
      if (fz) b.cover_focus = fz.value;
      var alts = {};
      $$('.ph-alt').forEach(function (x) { alts[x.dataset.altId] = x.value; });
      if (Object.keys(alts).length) b.photo_alts = alts;
      var slug = $('#f-slug');
      if (slug && slug.value.trim() && slug.value.trim() !== p.slug) b.slug = slug.value.trim();
      return b;
    }
    // ინახავს ფორმას; ახალი პროექტის შემთხვევაში ქმნის მონახაზს
    function save() {
      var b = collect();
      if (!b.title) { $('#f-title').focus(); return Promise.reject(new Error('ჯერ ჩაწერეთ სათაური')); }
      var req = p.id ? api('PUT', '/projects/' + p.id, b) : api('POST', '/projects', b);
      return req.then(function (d) {
        dirty = false;
        if (!p.id) {
          p = d.project;
          history.replaceState(null, '', '#/projects/' + p.id);
          currentHash = location.hash;
        } else p = d.project;
        return d;
      });
    }
    function rerender(d, pub) { renderEditor(d, pub); }

    $('#save').onclick = function () {
      var btn = this; btn.disabled = true;
      save().then(function (d) { toast('შენახულია'); rerender(d); }).catch(function (e) { toast(e.message, true); btn.disabled = false; });
    };
    $('#preview').onclick = function () {
      var w = window.open('about:blank', '_blank');
      save().then(function (d) { rerender(d); if (w) w.location.href = '/projects/' + d.project.slug; })
        .catch(function (e) { if (w) w.close(); toast(e.message, true); });
    };
    var pubBtn = $('#publish');
    if (pubBtn) pubBtn.onclick = function () {
      pubBtn.disabled = true;
      save().then(function () { return api('POST', '/projects/' + p.id + '/publish', {}); })
        .then(function (d) { rerender(d, true); window.scrollTo(0, 0); })
        .catch(function (e) { toast(e.message, true); pubBtn.disabled = false; });
    };
    var unpub = $('#unpublish');
    if (unpub) unpub.onclick = function () {
      if (!confirm('დაიმალოს პროექტი საიტიდან? ის შავ მონახაზში გადავა და ბმული დროებით აღარ გაიხსნება.')) return;
      api('POST', '/projects/' + p.id + '/unpublish', {}).then(function (d) { toast('პროექტი დაიმალა'); rerender(d); }).catch(function (e) { toast(e.message, true); });
    };
    var del = $('#del');
    if (del) del.onclick = function () {
      if (!confirm('წაიშალოს „' + p.title + '“ და მისი ყველა ფოტო? ამის დაბრუნება შეუძლებელია.')) return;
      api('DELETE', '/projects/' + p.id).then(function () { dirty = false; toast('პროექტი წაიშალა'); location.hash = '#/projects'; }).catch(function (e) { toast(e.message, true); });
    };
    bindCopy();

    // ფოტოების ატვირთვა
    $('#f-files').onchange = function () {
      var files = Array.prototype.slice.call(this.files || []);
      this.value = '';
      if (!files.length) return;
      var ready = p.id ? Promise.resolve() : save();
      ready.then(function () { uploadFiles(files); }).catch(function (e) { toast(e.message, true); });
    };

    function uploadFiles(files) {
      var box = $('#uploads');
      var queue = files.map(function (f) {
        var el = document.createElement('div');
        el.className = 'up';
        el.innerHTML = '<img alt=""><div><div class="name">' + esc(f.name) + '</div><div class="bar"><i></i></div><div class="msg">რიგშია…</div></div><span></span>';
        try { $('img', el).src = URL.createObjectURL(f); } catch (e) {}
        box.appendChild(el);
        return { file: f, el: el };
      });
      var okCount = 0, failCount = 0;
      function one(item) {
        var el = item.el;
        el.className = 'up';
        $('.msg', el).textContent = 'მუშავდება…';
        $('.bar i', el).style.width = '3%';
        $('span', el).innerHTML = '';
        return preparePhoto(item.file).then(function (fd) {
          $('.msg', el).textContent = 'იტვირთება…';
          return upload('POST', '/projects/' + p.id + '/photos', fd, function (r) { $('.bar i', el).style.width = Math.max(3, Math.round(r * 100)) + '%'; });
        }).then(function () {
          okCount++;
          el.className = 'up done'; $('.bar i', el).style.width = '100%'; $('.msg', el).textContent = 'აიტვირთა ✓';
        }, function (e) {
          failCount++;
          el.className = 'up err'; $('.msg', el).textContent = 'ვერ აიტვირთა: ' + e.message;
          var retry = document.createElement('button');
          retry.className = 'btn btn-sm'; retry.textContent = 'თავიდან';
          retry.onclick = function () { failCount--; one(item).then(refreshPhotos); };
          $('span', el).appendChild(retry);
        });
      }
      // ერთდროულად 2 ფოტო — ნელ ინტერნეტზეც სტაბილურია
      var i = 0;
      function worker() { if (i >= queue.length) return Promise.resolve(); var it = queue[i++]; return one(it).then(worker); }
      Promise.all([worker(), worker()]).then(function () {
        if (failCount) toast('აიტვირთა ' + okCount + ', ვერ აიტვირთა ' + failCount + '. სცადეთ „თავიდან“.', true);
        else toast('ყველა ფოტო აიტვირთა (' + okCount + ')');
        refreshPhotos(failCount === 0);
      });
    }
    function refreshPhotos(clearUploads) {
      api('GET', '/projects/' + p.id).then(function (d) {
        var pending = clearUploads ? null : $('#uploads').innerHTML;
        var keepDirty = dirty, vals = dirty ? collect() : null;
        renderEditor(d);
        if (keepDirty && vals) {
          $('#f-title').value = vals.title; $('#f-desc').value = vals.description; $('#f-meta').value = vals.meta_description;
          if (vals.photo_alts) $$('.ph-alt').forEach(function (x) { if (x.dataset.altId in vals.photo_alts) x.value = vals.photo_alts[x.dataset.altId]; });
          dirty = true;
        }
        if (pending) $$('.up.done', $('#uploads')).forEach(function (x) { x.remove(); });
      });
    }

    // ფოტოს ქმედებები
    $$('.ph').forEach(function (el) {
      var pid = Number(el.dataset.id);
      $$('[data-act]', el).forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.act;
          var ids = photos.map(function (x) { return x.id; });
          var i = ids.indexOf(pid);
          if (act === 'detail' || act === 'undetail') return api('PUT', '/projects/' + p.id, { detail_photo_id: act === 'detail' ? pid : null }).then(function () { toast(act === 'detail' ? 'დეტალის ფოტო არჩეულია' : 'დეტალი მოხსნილია'); refreshPhotos(true); }).catch(function (e) { toast(e.message, true); });
          if (act === 'cover') return api('PUT', '/projects/' + p.id + '/cover', { photo_id: pid }).then(function () { toast('ყდა შეიცვალა'); refreshPhotos(true); }).catch(function (e) { toast(e.message, true); });
          if (act === 'left' || act === 'right') {
            var j = act === 'left' ? i - 1 : i + 1;
            ids.splice(i, 1); ids.splice(j, 0, pid);
            return api('PUT', '/projects/' + p.id + '/photos/order', { ids: ids }).then(function () { refreshPhotos(true); }).catch(function (e) { toast(e.message, true); });
          }
          if (act === 'delete') {
            if (!confirm('წაიშალოს ეს ფოტო?')) return;
            return api('DELETE', '/photos/' + pid).then(function (r) { toast(r.project_unpublished ? 'ფოტო წაიშალა. ფოტოს გარეშე პროექტი მონახაზში გადავიდა.' : 'ფოტო წაიშალა'); refreshPhotos(true); }).catch(function (e) { toast(e.message, true); });
          }
          if (act === 'replace') {
            var inp = document.createElement('input');
            inp.type = 'file'; inp.accept = 'image/*';
            inp.onchange = function () {
              var f = inp.files && inp.files[0];
              if (!f) return;
              b.disabled = true; b.textContent = 'იტვირთება…';
              preparePhoto(f).then(function (fd) {
                return upload('PUT', '/photos/' + pid, fd, function (r) { b.textContent = Math.round(r * 100) + '%'; });
              }).then(function () { toast('ფოტო ჩანაცვლდა'); refreshPhotos(true); }, function (e) { toast('ვერ ჩანაცვლდა: ' + e.message, true); b.disabled = false; b.textContent = 'ჩანაცვლება'; });
            };
            inp.click();
          }
        };
      });
    });
  }

  function publishedBox(url, fresh) {
    return '<div class="published-box">' + (fresh ? '<h2>✓ პროექტი გამოქვეყნდა</h2>' : '<strong>პროექტის ბმული</strong>') +
      '<div class="url">' + esc(url) + '</div>' +
      '<div class="row"><button class="btn btn-ok" data-copy="' + esc(url) + '">პროექტის ბმულის კოპირება</button>' +
      '<a class="btn" href="' + esc(url) + '" target="_blank">გახსნა ↗</a></div>' +
      (fresh ? '<p class="hint">ჩასვით ეს ბმული Facebook-ის ან Instagram-ის პოსტში — ბარათზე ამ პროექტის ყდა გამოჩნდება.</p>' : '') + '</div>';
  }
  function bindCopy() {
    $$('[data-copy]').forEach(function (b) {
      b.onclick = function () {
        copyText(b.dataset.copy).then(function () { b.textContent = 'დაკოპირდა ✓'; toast('ბმული დაკოპირდა'); setTimeout(function () { b.textContent = 'პროექტის ბმულის კოპირება'; }, 2500); },
          function () { toast('კოპირება ვერ მოხერხდა — მონიშნეთ ბმული ხელით', true); });
      };
    });
  }

  // ---------- კატეგორიები ----------
  function viewCategories() {
    shell('categories', '', '<p class="loading">იტვირთება…</p>');
    api('GET', '/categories').then(function (d) { renderCategories(d.categories); }).catch(function (e) { toast(e.message, true); });
  }
  function renderCategories(cats) {
    state.categories = cats;
    var html = '<h1>კატეგორიები</h1><section class="card"><p class="hint">თანმიმდევრობა იგივეა, რაც მთავარ გვერდზე. თუ კატეგორიას ფოტო არ აქვს, გამოიყენება მისი ერთ-ერთი პროექტის ყდა. ცარიელი კატეგორია საიტზე არ ჩანს.</p>' +
      cats.map(function (c, i) {
        var im = c.image_key || c.fallback_sm;
        return '<div class="cat-row" data-id="' + c.id + '">' + (im ? '<img src="' + esc(img(im)) + '" alt="">' : '<span class="noimg"></span>') +
          '<div><div class="row"><input type="text" class="grow cat-name" value="' + esc(c.name) + '" aria-label="სახელი"><button class="btn btn-sm" data-a="save">შენახვა</button></div>' +
          '<label class="hint" for="ct-' + c.id + '">სათაური კატეგორიის გვერდზე (მაგ.: „სამზარეულოები შეკვეთით“)</label><input type="text" id="ct-' + c.id + '" class="cat-title" maxlength="120" value="' + esc(c.title || '') + '">' +
          '<label class="hint" for="ci-' + c.id + '">მოკლე შესავალი (2–3 წინადადება ამ კატეგორიის ნამუშევრებზე)</label><textarea id="ci-' + c.id + '" class="cat-intro" maxlength="1000" rows="3">' + esc(c.intro || '') + '</textarea>' +
          '<p class="hint">ტექსტები ინახება ღილაკით „შენახვა“. /category/' + esc(c.slug) + ' · ' + c.count + ' გამოქვეყნებული' + (c.image_key ? ' · საკუთარი ფოტო' : '') + '</p>' +
          '<div class="row"><button class="btn btn-sm" data-a="up" ' + (i === 0 ? 'disabled' : '') + '>↑</button><button class="btn btn-sm" data-a="down" ' + (i === cats.length - 1 ? 'disabled' : '') + '>↓</button>' +
          '<button class="btn btn-sm" data-a="img">ფოტოს შეცვლა</button>' + (c.image_key ? '<button class="btn btn-sm" data-a="noimg">ფოტოს მოხსნა</button>' : '') +
          '<button class="btn btn-sm btn-danger" data-a="del">წაშლა</button></div></div></div>';
      }).join('') + '</section>' +
      '<section class="card"><h2>ახალი კატეგორია</h2><form id="newcat" class="row"><input type="text" class="grow" id="nc" placeholder="მაგ.: საბავშვო ოთახი" required><button class="btn btn-primary">დამატება</button></form></section>';
    shell('categories', '', html);
    $('#newcat').onsubmit = function (e) {
      e.preventDefault();
      api('POST', '/categories', { name: $('#nc').value }).then(function (d) { toast('კატეგორია დაემატა'); renderCategories(d.categories); }).catch(function (e) { toast(e.message, true); });
    };
    $$('.cat-row').forEach(function (row) {
      var id = Number(row.dataset.id);
      $$('[data-a]', row).forEach(function (b) {
        b.onclick = function () {
          var a = b.dataset.a;
          var ids = cats.map(function (c) { return c.id; });
          var i = ids.indexOf(id);
          var done = function (d) { renderCategories(d.categories); };
          var fail = function (e) { toast(e.message, true); };
          if (a === 'save') return api('PUT', '/categories/' + id, { name: $('.cat-name', row).value, title: $('.cat-title', row).value, intro: $('.cat-intro', row).value }).then(function (d) { toast('შენახულია'); done(d); }, fail);
          if (a === 'up' || a === 'down') { ids.splice(i, 1); ids.splice(a === 'up' ? i - 1 : i + 1, 0, id); return api('PUT', '/categories/order', { ids: ids }).then(done, fail); }
          if (a === 'del') { if (!confirm('წაიშალოს კატეგორია?')) return; return api('DELETE', '/categories/' + id).then(function (d) { toast('წაიშალა'); done(d); }, fail); }
          if (a === 'noimg') return api('DELETE', '/categories/' + id + '/image').then(done, fail);
          if (a === 'img') pickAndUpload('/categories/' + id + '/image', b, function (d) { done(d); });
        };
      });
    });
  }

  function pickAndUpload(path, btn, cb) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var label = btn.textContent;
      btn.disabled = true; btn.textContent = 'იტვირთება…';
      preparePhoto(f).then(function (fd) {
        return upload('POST', path, fd, function (r) { btn.textContent = Math.round(r * 100) + '%'; });
      }).then(function (d) { toast('ფოტო განახლდა'); cb(d); }, function (e) { toast('ვერ აიტვირთა: ' + e.message, true); btn.disabled = false; btn.textContent = label; });
    };
    inp.click();
  }

  // ---------- პარამეტრები ----------
  var POS = [['50% 50%', 'ცენტრი'], ['50% 20%', 'ზედა ნაწილი'], ['50% 80%', 'ქვედა ნაწილი'], ['25% 50%', 'მარცხენა ნაწილი'], ['75% 50%', 'მარჯვენა ნაწილი']];
  function posSelect(id, val) {
    return '<select id="' + id + '">' + POS.map(function (p) { return '<option value="' + p[0] + '"' + (p[0] === val ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select>';
  }
  function viewSettings() {
    shell('settings', '', '<p class="loading">იტვირთება…</p>');
    api('GET', '/settings').then(function (d) { renderSettings(d.settings); }).catch(function (e) { toast(e.message, true); });
  }
  function imgField(key, label, hint, s) {
    var v = s[key];
    return '<label>' + label + '</label>' + (hint ? '<p class="hint">' + hint + '</p>' : '') +
      '<div class="img-field">' + (v ? '<img src="' + esc(img(v)) + '" alt="">' : '<span class="noimg"></span>') +
      '<div class="row"><button type="button" class="btn btn-sm" data-img="' + key + '">' + (v ? 'შეცვლა' : 'ატვირთვა') + '</button>' +
      (v ? '<button type="button" class="btn btn-sm btn-danger" data-clear="' + key + '">მოხსნა</button>' : '') + '</div></div>';
  }
  function field(key, label, s, type, hint) {
    return '<label for="s-' + key + '">' + label + '</label>' + (hint ? '<p class="hint">' + hint + '</p>' : '') +
      (type === 'textarea' ? '<textarea id="s-' + key + '" data-key="' + key + '">' + esc(s[key]) + '</textarea>'
        : '<input id="s-' + key + '" data-key="' + key + '" type="' + (type || 'text') + '" value="' + esc(s[key]) + '">');
  }
  function renderSettings(s) {
    state.settings = s;
    var html = '<h1>საიტის პარამეტრები</h1><form id="sform">' +
      '<section class="card"><h2>სახელოსნო</h2>' + field('business_name', 'სახელოსნოს სახელი', s) +
      imgField('logo_key', 'ლოგო', 'სასურველია კვადრატული.', s) + '</section>' +
      '<section class="card"><h2>მთავარი გვერდი</h2>' +
      '<p class="hint">პირველ ეკრანზე ჩანს „შერჩეული პროექტების“ პირველი პროექტის ყდა (სასურველია ფართო, ჰორიზონტალური ფოტო). შემდეგი სამი პროექტი ჩანს „შესრულებულ პროექტებში“, ყდით და დეტალით. თანმიმდევრობა იცვლება: პროექტები → შერჩეული პროექტები.</p>' +
      field('home_title', 'მთავარი გვერდის სათაური ბრაუზერის ჩანართსა და Google-ში', s) +
      field('hero_kicker', 'პატარა წარწერა სათაურის ზემოთ (არასავალდებულო)', s) +
      field('hero_title', 'სათაური', s) + field('hero_lead', 'მოკლე წინადადება სათაურის ქვეშ (მაგ., სლოგანი)', s) + field('hero_text', 'აღწერა საძიებო სისტემებისა და გაზიარებისთვის', s, 'textarea') +
      field('cta_title', 'ბოლო მოწვევის სათაური', s) + field('cta_text', 'ბოლო მოწვევის ტექსტი', s) + '</section>' +
      '<section class="card"><h2>კონტაქტი</h2><p class="hint">ცარიელი არხი საიტზე არ გამოჩნდება.</p>' +
      field('phone', 'ტელეფონი', s, 'tel', 'მაგ.: +995 5XX XX XX XX') + field('phone2', 'დამატებითი ტელეფონი', s, 'tel') +
      field('whatsapp', 'WhatsApp ნომერი', s, 'tel', 'ქვეყნის კოდით, მაგ.: 9955XXXXXXXX') +
      field('messenger_url', 'Messenger ბმული', s, 'url', 'მაგ.: https://m.me/თქვენი-გვერდი') +
      field('facebook_url', 'Facebook გვერდი', s, 'url') + field('instagram_url', 'Instagram', s, 'url') +
      field('service_area', 'მომსახურების ქალაქი ან რეგიონი', s) + field('work_hours', 'სამუშაო საათები (არასავალდებულო)', s, 'textarea') +
      '</section></form>' +
      '<section class="card"><h2>პაროლის შეცვლა</h2><form id="pwform">' +
      '<label for="pw-cur">მიმდინარე პაროლი</label><input id="pw-cur" type="password" autocomplete="current-password" required>' +
      '<label for="pw-new">ახალი პაროლი (მინ. 10 სიმბოლო)</label><input id="pw-new" type="password" autocomplete="new-password" minlength="10" required>' +
      '<p></p><button class="btn" type="submit">პაროლის შეცვლა</button></form></section>' +
      '<div class="actionbar"><div class="wrap" style="grid-template-columns:1fr"><button class="btn btn-primary" id="ssave">პარამეტრების შენახვა</button></div></div>';
    shell('settings', '', html);
    $('#sform').addEventListener('input', function () { dirty = true; });
    $('#pwform').onsubmit = function (e) {
      e.preventDefault();
      api('POST', '/password', { current: $('#pw-cur').value, next: $('#pw-new').value })
        .then(function () { $('#pw-cur').value = ''; $('#pw-new').value = ''; toast('პაროლი შეიცვალა'); })
        .catch(function (err) { toast(err.message, true); });
    };
    $('#ssave').onclick = function () {
      var b = {};
      $$('[data-key]').forEach(function (el) { b[el.dataset.key] = el.value; });
      api('PUT', '/settings', b).then(function (d) { dirty = false; toast('შენახულია'); renderSettings(d.settings); }).catch(function (e) { toast(e.message, true); });
    };
    $$('[data-img]').forEach(function (b) {
      b.onclick = function () {
        if (dirty) { toast('ჯერ შეინახეთ ტექსტური ცვლილებები', true); return; }
        pickAndUpload('/settings/image/' + b.dataset.img, b, function (d) { renderSettings(d.settings); });
      };
    });
    $$('[data-clear]').forEach(function (b) {
      b.onclick = function () {
        if (dirty) { toast('ჯერ შეინახეთ ტექსტური ცვლილებები', true); return; }
        api('DELETE', '/settings/image/' + b.dataset.clear).then(function (d) { renderSettings(d.settings); }).catch(function (e) { toast(e.message, true); });
      };
    });
  }

  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  function boot() {
    return api('GET', '/me').then(function (me) {
      state.me = me;
      return api('GET', '/settings').then(function (d) { state.settings = d.settings; });
    }).then(route).catch(function () { if (!state.me) renderLogin(); });
  }
  boot();
})();
