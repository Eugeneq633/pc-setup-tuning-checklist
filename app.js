(function () {
  'use strict';

  var DATA_URL = 'data.json';
  var STORAGE_KEY = 'pcChecklist.done';
  var DIFFICULTY = { easy: 'Легко', medium: 'Середньо', hard: 'Складно' };
  var DIFF_RANK = { easy: 1, medium: 2, hard: 3 };
  var CIRC = 326.7;

  /* іконки: статичний довірений набір (тип Feather) */
  var ICONS = {
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    window: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/>',
    game: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/>'
  };
  function icon(name, size) {
    var st = size ? ' style="width:' + size + 'px;height:' + size + 'px"' : '';
    return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"' + st + '>' + (ICONS[name] || '') + '</svg>';
  }

  var state = { steps: [], categories: [], done: {}, category: 'all', status: 'all', sort: 'default', mode: 'all', query: '' };
  var memoryFallback = {};
  var celebrated = false;
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  function load(key) { try { return localStorage.getItem(key); } catch (e) { return memoryFallback[key] || null; } }
  function save(key, val) { try { localStorage.setItem(key, val); } catch (e) { memoryFallback[key] = val; } }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function category(id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return { id: id, title: id, icon: 'cpu' };
  }
  function stepIndex(s) { return state.steps.indexOf(s) + 1; }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
  }
  function fmtMin(m) {
    if (m < 60) return m + ' хв';
    return Math.floor(m / 60) + ' г ' + (m % 60) + ' хв';
  }
  function rank(p) {
    if (p >= 100) return 'Майстер ПК';
    if (p >= 75) return 'Профі';
    if (p >= 40) return 'Досвідчений';
    if (p > 0) return 'Початківець';
    return 'Новачок';
  }

  /* статичні іконки в розмітці */
  function hydrateIcons() {
    var nodes = document.querySelectorAll('[data-i]');
    for (var i = 0; i < nodes.length; i++) nodes[i].innerHTML = icon(nodes[i].getAttribute('data-i'));
    $('to-top').innerHTML = icon('up', 22);
    setMenuIcon(false);
  }
  function setMenuIcon(open) { $('menu-btn').innerHTML = icon(open ? 'x' : 'menu', 20); }

  /* ---------- тема ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var dark = t === 'dark';
    $('theme-icon').innerHTML = icon(dark ? 'sun' : 'moon', 18);
    $('theme-toggle').setAttribute('aria-pressed', String(dark));
    $('theme-toggle').setAttribute('aria-label', dark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему');
  }
  function initTheme() {
    applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    $('theme-toggle').addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      save('theme', next);
    });
  }

  /* ---------- навігація ---------- */
  function setMenu(open) {
    $('menu').classList.toggle('open', open);
    $('menu-btn').setAttribute('aria-expanded', String(open));
    $('menu-btn').setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
    setMenuIcon(open);
  }
  function initNav() {
    $('menu-btn').addEventListener('click', function () { setMenu(!$('menu').classList.contains('open')); });
    $('menu').addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    $('to-top').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    window.addEventListener('scroll', function () { $('to-top').hidden = window.scrollY < 600; }, { passive: true });

    var rv = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { threshold: 0.12 });
      for (var i = 0; i < rv.length; i++) io.observe(rv[i]);
    } else {
      for (var j = 0; j < rv.length; j++) rv[j].classList.add('in');
    }
  }

  /* ---------- прогрес ---------- */
  function loadDone() {
    try {
      var obj = JSON.parse(load(STORAGE_KEY) || '{}');
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch (e) { return {}; }
  }
  function saveDone() { save(STORAGE_KEY, JSON.stringify(state.done)); }

  function updateProgress() {
    var total = state.steps.length;
    var doneN = state.steps.filter(function (s) { return state.done[s.id]; }).length;
    var pct = total ? Math.round(doneN / total * 100) : 0;
    var left = state.steps.reduce(function (a, s) { return a + (state.done[s.id] ? 0 : (s.minutes || 0)); }, 0);
    var txt = doneN + ' з ' + total + ' кроків';

    $('progress-text').textContent = txt;
    $('tools-text').textContent = txt + ' (' + pct + '%) · ще ' + fmtMin(left);
    $('bar-fill').style.width = pct + '%';
    $('bar-fill').parentNode.setAttribute('aria-valuenow', String(pct));
    $('nav-fill').style.width = pct + '%';
    $('ring-fg').style.strokeDashoffset = String(CIRC * (1 - pct / 100));
    $('ring-pct').textContent = pct;
    $('ring-rank').textContent = rank(pct);
    $('st-total').textContent = total;
    $('st-cats').textContent = state.categories.length;
    $('st-left').textContent = fmtMin(left);
    $('st-left2').textContent = fmtMin(left);

    renderNextList();
    renderCatGrid();
    renderChips();

    if (total && doneN === total) {
      if (!celebrated) { celebrated = true; confetti(); toast('Усі кроки виконано. Чудова робота!'); }
    } else { celebrated = false; }
  }

  function renderNextList() {
    var ol = $('hc-next');
    ol.textContent = '';
    var todo = state.steps.filter(function (s) { return !state.done[s.id]; }).slice(0, 3);
    if (!todo.length) { var li0 = el('li'); li0.appendChild(el('span', 'small', 'Усе виконано')); ol.appendChild(li0); return; }
    todo.forEach(function (s) {
      var li = el('li');
      var b = el('button');
      b.type = 'button';
      b.setAttribute('data-cat', s.category);
      var ci = el('span', 'hi'); ci.innerHTML = icon(category(s.category).icon, 18);
      b.appendChild(ci);
      b.appendChild(el('span', 't', s.title));
      b.appendChild(el('span', 'm', s.minutes + ' хв'));
      b.addEventListener('click', function () { goToStep(s); });
      li.appendChild(b);
      ol.appendChild(li);
    });
  }

  function catCounts(c) {
    var all = state.steps.filter(function (s) { return s.category === c.id; });
    var n = all.filter(function (s) { return state.done[s.id]; }).length;
    return { n: n, total: all.length, pct: all.length ? Math.round(n / all.length * 100) : 0 };
  }

  function renderHeroCats() {
    var box = $('hc-cats');
    box.textContent = '';
    state.categories.forEach(function (c) {
      var k = catCounts(c);
      var row = el('div', 'hc-cat');
      row.setAttribute('data-cat', c.id);
      var ic = el('span'); ic.innerHTML = icon(c.icon, 18);
      var tr = el('div', 'tr'); var f = document.createElement('i'); f.style.width = k.pct + '%'; tr.appendChild(f);
      row.appendChild(ic); row.appendChild(tr); row.appendChild(el('span', null, k.n + '/' + k.total));
      row.title = c.title;
      box.appendChild(row);
    });
  }

  function renderCatGrid() {
    var box = $('cat-grid');
    box.textContent = '';
    state.categories.forEach(function (c) {
      var k = catCounts(c);
      var b = el('button', 'cat');
      b.type = 'button';
      b.setAttribute('data-cat', c.id);
      var ci = el('div', 'ci'); ci.innerHTML = icon(c.icon);
      b.appendChild(ci);
      b.appendChild(el('h3', null, c.title));
      b.appendChild(el('p', 'sub', k.n + ' з ' + k.total + ' виконано'));
      var tr = el('div', 'tr'); var f = document.createElement('i'); f.style.width = k.pct + '%'; tr.appendChild(f); b.appendChild(tr);
      var go = el('div', 'go'); go.appendChild(el('span', null, 'Відкрити кроки')); var a = el('span'); a.innerHTML = icon('arrow', 16); go.appendChild(a);
      b.appendChild(go);
      b.addEventListener('click', function () {
        state.category = c.id;
        renderChips(); renderList();
        $('list-section').scrollIntoView({ behavior: 'smooth' });
      });
      box.appendChild(b);
    });
  }

  /* ---------- фільтри ---------- */
  function matches(s) {
    if (state.category !== 'all' && s.category !== state.category) return false;
    if (state.mode === 'gaming' && !s.gaming) return false;
    var done = !!state.done[s.id];
    if (state.status === 'done' && !done) return false;
    if (state.status === 'todo' && done) return false;
    if (state.query) {
      var hay = (s.title + ' ' + s.description + ' ' + (s.details || []).join(' ') + ' ' + category(s.category).title).toLowerCase();
      if (hay.indexOf(state.query) === -1) return false;
    }
    return true;
  }
  function sorted(arr) {
    var a = arr.slice(), m = state.sort;
    if (m === 'time-asc') a.sort(function (x, y) { return (x.minutes || 0) - (y.minutes || 0); });
    else if (m === 'time-desc') a.sort(function (x, y) { return (y.minutes || 0) - (x.minutes || 0); });
    else if (m === 'diff-asc') a.sort(function (x, y) { return (DIFF_RANK[x.difficulty] || 0) - (DIFF_RANK[y.difficulty] || 0); });
    else if (m === 'diff-desc') a.sort(function (x, y) { return (DIFF_RANK[y.difficulty] || 0) - (DIFF_RANK[x.difficulty] || 0); });
    return a;
  }

  function renderChips() {
    var box = $('chips');
    box.textContent = '';
    var all = [{ id: 'all', title: 'Усі', icon: 'check' }].concat(state.categories);
    all.forEach(function (c) {
      var b = el('button', 'chip');
      b.type = 'button';
      b.setAttribute('data-cat', c.id);
      b.setAttribute('aria-pressed', String(state.category === c.id));
      var ic = el('span'); ic.innerHTML = icon(c.icon, 16);
      b.appendChild(ic);
      b.appendChild(el('span', null, c.title));
      b.addEventListener('click', function () { state.category = c.id; renderChips(); renderList(); });
      box.appendChild(b);
    });
  }

  function renderItem(s, i) {
    var done = !!state.done[s.id];
    var cat = category(s.category);
    var item = el('article', 'item' + (done ? ' done' : ''));
    item.id = 'step-' + s.id;
    item.setAttribute('data-cat', s.category);
    item.style.setProperty('--i', Math.min(i, 10));

    var chk = el('div', 'check');
    var cb = document.createElement('input');
    cb.type = 'checkbox'; cb.id = 'cb-' + s.id; cb.checked = done;
    cb.setAttribute('aria-label', 'Виконано: ' + s.title);
    var box = el('span'); box.innerHTML = icon('check', 18);
    chk.appendChild(cb); chk.appendChild(box);
    cb.addEventListener('change', function () {
      if (cb.checked) state.done[s.id] = true; else delete state.done[s.id];
      saveDone();
      updateProgress();
      if (state.status !== 'all') renderList(); else item.classList.toggle('done', cb.checked);
    });

    var body = el('div', 'item-body');
    var top = el('div', 'top-line');
    top.appendChild(el('span', 'num', String(stepIndex(s)).padStart(2, '0')));
    var badge = el('span', 'badge'); badge.innerHTML = icon(cat.icon); badge.appendChild(document.createTextNode(cat.title));
    top.appendChild(badge);
    body.appendChild(top);

    var title = el('label', 'item-title', s.title);
    title.setAttribute('for', cb.id);
    body.appendChild(title);
    body.appendChild(el('p', 'item-desc', s.description));

    var meta = el('div', 'meta');
    var rk = DIFF_RANK[s.difficulty] || 1;
    var diff = el('span', 'diff');
    diff.setAttribute('title', 'Складність: ' + (DIFFICULTY[s.difficulty] || ''));
    for (var d = 1; d <= 3; d++) { var dot = document.createElement('i'); if (d <= rk) dot.className = 'on'; diff.appendChild(dot); }
    diff.appendChild(document.createTextNode(' ' + (DIFFICULTY[s.difficulty] || '')));
    meta.appendChild(diff);
    if (s.minutes) { var tm = el('span'); tm.innerHTML = icon('clock', 15); tm.appendChild(document.createTextNode('≈ ' + s.minutes + ' хв')); meta.appendChild(tm); }
    if (s.gaming) meta.appendChild(el('span', 'game-tag', 'Для ігор'));
    body.appendChild(meta);

    if (s.details && s.details.length) {
      var det = el('details', 'more');
      var sm = el('summary'); sm.appendChild(document.createTextNode('Як це зробити')); var ch = el('span'); ch.innerHTML = icon('chevron', 16); sm.appendChild(ch);
      det.appendChild(sm);
      var ol = el('ol');
      s.details.forEach(function (t) { ol.appendChild(el('li', null, t)); });
      det.appendChild(ol);
      body.appendChild(det);
    }

    item.appendChild(chk);
    item.appendChild(body);
    return item;
  }

  function renderList() {
    var list = $('list');
    list.textContent = '';
    var shown = sorted(state.steps.filter(matches));
    shown.forEach(function (s, i) { list.appendChild(renderItem(s, i)); });
    $('empty').hidden = shown.length !== 0;
    $('count').textContent = 'Показано ' + shown.length + ' з ' + state.steps.length;
  }

  function setAllDetails(open) {
    var ds = document.querySelectorAll('#list details');
    for (var i = 0; i < ds.length; i++) ds[i].open = open;
  }

  function goToStep(s) {
    state.category = 'all'; state.status = 'all'; state.query = ''; state.mode = 'all';
    $('status').value = 'all'; $('search').value = '';
    syncMode();
    renderChips(); renderList();
    var node = $('step-' + s.id);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      node.classList.remove('pulse'); void node.offsetWidth; node.classList.add('pulse');
      var d = node.querySelector('details'); if (d) d.open = true;
    }
  }
  function nextStep() {
    var next = null;
    for (var i = 0; i < state.steps.length; i++) if (!state.done[state.steps[i].id]) { next = state.steps[i]; break; }
    if (!next) { toast('Усі кроки вже виконано'); return; }
    goToStep(next);
  }
  function syncMode() {
    var bs = document.querySelectorAll('#mode button');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(bs[i].getAttribute('data-mode') === state.mode));
  }

  /* ---------- експорт / імпорт ---------- */
  function exportProgress() {
    var payload = { app: 'pc-setup-tuning-checklist', exported: new Date().toISOString(), done: Object.keys(state.done) };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'checklist-progress.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Прогрес збережено у файл');
  }
  function importProgress(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.done)) throw new Error('bad');
        var known = {}; state.steps.forEach(function (s) { known[s.id] = true; });
        var next = {}; data.done.forEach(function (id) { if (known[id]) next[id] = true; });
        state.done = next; saveDone(); renderList(); updateProgress();
        toast('Прогрес завантажено: ' + Object.keys(next).length + ' кроків');
      } catch (e) { toast('Не вдалося прочитати файл'); }
    };
    reader.readAsText(file);
  }

  /* ---------- конфеті ---------- */
  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = $('confetti'), ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    var colors = ['#ff4d8d', '#8f78ff', '#ffbf70', '#52e2a2', '#6fcfff'];
    var ps = [];
    for (var i = 0; i < 140; i++) ps.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, vx: Math.random() * 4 - 2, vy: 2 + Math.random() * 4, s: 5 + Math.random() * 6, c: colors[i % colors.length], r: Math.random() * 6 });
    var t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ps.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.r += .1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); });
      if (t - t0 < 3500) requestAnimationFrame(frame); else ctx.clearRect(0, 0, cv.width, cv.height);
    })(t0);
  }

  function showError(msg) { var e = $('error'); e.textContent = msg; e.hidden = false; }

  /* ---------- запуск ---------- */
  function init() {
    hydrateIcons();
    initTheme();
    initNav();

    $('search').addEventListener('input', function (e) { state.query = e.target.value.trim().toLowerCase(); renderList(); });
    $('status').addEventListener('change', function (e) { state.status = e.target.value; renderList(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderList(); });
    $('mode').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      state.mode = b.getAttribute('data-mode'); syncMode(); renderList();
    });
    $('expand').addEventListener('click', function () { setAllDetails(true); });
    $('collapse').addEventListener('click', function () { setAllDetails(false); });
    var nx = document.querySelectorAll('[data-action="next"]');
    for (var i = 0; i < nx.length; i++) nx[i].addEventListener('click', nextStep);
    $('export').addEventListener('click', exportProgress);
    $('import').addEventListener('click', function () { $('import-file').click(); });
    $('import-file').addEventListener('change', function (e) { if (e.target.files[0]) importProgress(e.target.files[0]); e.target.value = ''; });
    $('print').addEventListener('click', function () { window.print(); });
    window.addEventListener('beforeprint', function () { setAllDetails(true); });
    $('reset').addEventListener('click', function () {
      if (!window.confirm('Скинути весь прогрес?')) return;
      state.done = {}; saveDone(); updateProgress(); renderList();
      toast('Прогрес скинуто');
    });

    fetch(DATA_URL)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (!data || !Array.isArray(data.steps) || !Array.isArray(data.categories)) throw new Error('Невірна структура data.json');
        state.steps = data.steps;
        state.categories = data.categories;
        state.done = loadDone();
        celebrated = state.steps.length > 0 && state.steps.every(function (s) { return state.done[s.id]; });
        renderList();
        updateProgress();
      })
      .catch(function (err) {
        showError(location.protocol === 'file:'
          ? 'Не вдалося завантажити data.json. Відкрийте сайт через локальний сервер (python -m http.server) або GitHub Pages: браузер блокує fetch для файлів file://.'
          : 'Не вдалося завантажити data.json (' + err.message + ').');
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
