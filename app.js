(function () {
  'use strict';

  var DATA_URL = 'data/data.json';
  var STORAGE_KEY = 'pcChecklist.done';
  var DIFFICULTY = { easy: 'Легко', medium: 'Середньо', hard: 'Складно' };
  var DIFF_RANK = { easy: 1, medium: 2, hard: 3 };

  var state = { steps: [], categories: [], done: {}, category: 'all', status: 'all', sort: 'default', query: '' };
  var memoryFallback = {};
  var celebrated = false;
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- сховище ---------- */
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return memoryFallback[key] || null; } }
  function save(key, val) { try { localStorage.setItem(key, val); } catch (e) { memoryFallback[key] = val; } }

  /* ---------- утиліти ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function category(id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return { id: id, title: id, icon: '📌' };
  }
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

  /* ---------- тема ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var dark = t === 'dark';
    $('theme-icon').textContent = dark ? '☀️' : '🌙';
    $('theme-label').textContent = dark ? 'Світла тема' : 'Темна тема';
    $('theme-toggle').setAttribute('aria-pressed', String(dark));
  }
  function initTheme() {
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
    $('theme-toggle').addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      save('theme', next);
    });
  }

  /* ---------- меню та «нагору» ---------- */
  function setMenu(open) {
    $('menu').classList.toggle('open', open);
    $('menu-btn').setAttribute('aria-expanded', String(open));
    $('menu-btn').textContent = open ? '✕' : '☰';
    $('menu-btn').setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
  }
  function initNav() {
    $('menu-btn').addEventListener('click', function () { setMenu(!$('menu').classList.contains('open')); });
    $('menu').addEventListener('click', function (e) { if (e.target.tagName === 'A') setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    $('to-top').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    window.addEventListener('scroll', function () { $('to-top').hidden = window.scrollY < 500; }, { passive: true });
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
    var done = state.steps.filter(function (s) { return state.done[s.id]; });
    var pct = total ? Math.round(done.length / total * 100) : 0;
    var left = state.steps.reduce(function (a, s) { return a + (state.done[s.id] ? 0 : (s.minutes || 0)); }, 0);

    $('progress-text').textContent = done.length + ' з ' + total + ' кроків (' + pct + '%)';
    $('bar-fill').style.width = pct + '%';
    $('bar-fill').parentNode.setAttribute('aria-valuenow', String(pct));
    $('st-total').textContent = total;
    $('st-done').textContent = done.length;
    $('st-left').textContent = fmtMin(left);

    renderCatProgress();
    renderChips();

    if (total && done.length === total) {
      if (!celebrated) { celebrated = true; confetti(); toast('🎉 Усі кроки виконано! Чудова робота!'); }
    } else { celebrated = false; }
  }

  function renderCatProgress() {
    var box = $('cat-progress');
    box.textContent = '';
    state.categories.forEach(function (c) {
      var all = state.steps.filter(function (s) { return s.category === c.id; });
      var n = all.filter(function (s) { return state.done[s.id]; }).length;
      var b = el('button', 'cp');
      b.type = 'button';
      b.setAttribute('data-cat', c.id);
      b.setAttribute('aria-label', c.title + ': ' + n + ' з ' + all.length + '. Показати категорію');
      var top = el('div', 'cp-top');
      top.appendChild(el('span', null, c.icon + ' ' + c.title));
      top.appendChild(el('span', null, n + '/' + all.length));
      var bar = el('div', 'cp-bar');
      var fill = document.createElement('i');
      fill.style.width = (all.length ? Math.round(n / all.length * 100) : 0) + '%';
      bar.appendChild(fill);
      b.appendChild(top);
      b.appendChild(bar);
      b.addEventListener('click', function () {
        state.category = c.id;
        renderChips();
        renderList();
        $('filters').scrollIntoView({ behavior: 'smooth' });
      });
      box.appendChild(b);
    });
  }

  /* ---------- фільтри та сортування ---------- */
  function matches(s) {
    if (state.category !== 'all' && s.category !== state.category) return false;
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
    var a = arr.slice();
    var m = state.sort;
    if (m === 'time-asc') a.sort(function (x, y) { return (x.minutes || 0) - (y.minutes || 0); });
    else if (m === 'time-desc') a.sort(function (x, y) { return (y.minutes || 0) - (x.minutes || 0); });
    else if (m === 'diff-asc') a.sort(function (x, y) { return (DIFF_RANK[x.difficulty] || 0) - (DIFF_RANK[y.difficulty] || 0); });
    else if (m === 'diff-desc') a.sort(function (x, y) { return (DIFF_RANK[y.difficulty] || 0) - (DIFF_RANK[x.difficulty] || 0); });
    return a;
  }

  /* ---------- відображення ---------- */
  function renderChips() {
    var box = $('chips');
    box.textContent = '';
    var all = [{ id: 'all', title: 'Усі категорії', icon: '📋' }].concat(state.categories);
    all.forEach(function (c) {
      var b = el('button', 'chip', c.icon + ' ' + c.title);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.category === c.id));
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
    item.style.setProperty('--i', Math.min(i, 12));
    var row = el('div', 'item-row');

    row.appendChild(el('div', 'ico', cat.icon)).setAttribute('aria-hidden', 'true');

    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'cb-' + s.id;
    cb.checked = done;
    cb.addEventListener('change', function () {
      if (cb.checked) state.done[s.id] = true; else delete state.done[s.id];
      saveDone();
      updateProgress();
      if (state.status !== 'all') renderList(); else item.classList.toggle('done', cb.checked);
    });

    var body = el('div', 'item-body');
    var title = el('label', 'item-title', s.title);
    title.setAttribute('for', cb.id);
    body.appendChild(title);
    body.appendChild(el('p', 'item-desc', s.description));

    var meta = el('div', 'meta');
    meta.appendChild(el('span', 'tag', cat.title));
    if (DIFFICULTY[s.difficulty]) meta.appendChild(el('span', 'tag t-' + s.difficulty, DIFFICULTY[s.difficulty]));
    if (s.minutes) meta.appendChild(el('span', 'tag', '⏱ ≈ ' + s.minutes + ' хв'));
    body.appendChild(meta);

    if (s.details && s.details.length) {
      var d = el('details', 'more');
      d.appendChild(el('summary', null, 'Як це зробити'));
      var ol = el('ol');
      s.details.forEach(function (t) { ol.appendChild(el('li', null, t)); });
      d.appendChild(ol);
      body.appendChild(d);
    }

    row.appendChild(cb);
    row.appendChild(body);
    item.appendChild(row);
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

  /* ---------- «Наступний крок» ---------- */
  function nextStep() {
    var next = null;
    for (var i = 0; i < state.steps.length; i++) if (!state.done[state.steps[i].id]) { next = state.steps[i]; break; }
    if (!next) { toast('🎉 Усі кроки вже виконано!'); return; }
    state.category = 'all'; state.status = 'all'; state.query = '';
    $('status').value = 'all'; $('search').value = '';
    renderChips();
    renderList();
    var node = $('step-' + next.id);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      node.classList.remove('pulse');
      void node.offsetWidth;
      node.classList.add('pulse');
      var d = node.querySelector('details');
      if (d) d.open = true;
    }
  }

  /* ---------- експорт / імпорт ---------- */
  function exportProgress() {
    var payload = { app: 'pc-setup-tuning-checklist', exported: new Date().toISOString(), done: Object.keys(state.done) };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'checklist-progress.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('⬇️ Прогрес збережено у файл');
  }
  function importProgress(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.done)) throw new Error('bad');
        var known = {};
        state.steps.forEach(function (s) { known[s.id] = true; });
        var next = {};
        data.done.forEach(function (id) { if (known[id]) next[id] = true; });
        state.done = next;
        saveDone();
        renderList();
        updateProgress();
        toast('⬆️ Прогрес завантажено: ' + Object.keys(next).length + ' кроків');
      } catch (e) { toast('⚠️ Не вдалося прочитати файл'); }
    };
    reader.readAsText(file);
  }

  /* ---------- конфеті ---------- */
  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = $('confetti'), ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    var colors = ['#6d28d9', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#ec4899'];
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
    initTheme();
    initNav();

    $('search').addEventListener('input', function (e) { state.query = e.target.value.trim().toLowerCase(); renderList(); });
    $('status').addEventListener('change', function (e) { state.status = e.target.value; renderList(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderList(); });
    $('expand').addEventListener('click', function () { setAllDetails(true); });
    $('collapse').addEventListener('click', function () { setAllDetails(false); });
    $('next-step').addEventListener('click', nextStep);
    $('export').addEventListener('click', exportProgress);
    $('import').addEventListener('click', function () { $('import-file').click(); });
    $('import-file').addEventListener('change', function (e) { if (e.target.files[0]) importProgress(e.target.files[0]); e.target.value = ''; });
    $('print').addEventListener('click', function () { window.print(); });
    window.addEventListener('beforeprint', function () { setAllDetails(true); });
    $('reset').addEventListener('click', function () {
      if (!window.confirm('Скинути весь прогрес?')) return;
      state.done = {};
      saveDone();
      updateProgress();
      renderList();
      toast('🗑️ Прогрес скинуто');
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
