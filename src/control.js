(() => {
  'use strict';
  const E = window.DropdownEffects;
  const $ = (id) => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.2,0,0,1)';
  const STORE = 'dropdown.v1';
  const DELAYS = [[0, 'Sofort'], [10, '10 s'], [60, '1 min'], [300, '5 min']];

  // ---------- state ----------
  const state = { on: {}, opts: {}, sel: 'line', delay: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved) Object.assign(state, saved);
  } catch { /* first start or blocked storage: defaults */ }
  if (!E.DEFS.some((d) => d.id === state.sel)) state.sel = 'line';
  for (const d of E.DEFS) state.opts[d.id] = Object.assign(E.defaults(d.id), state.opts[d.id]);
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* ignore */ } };
  const def = (id) => E.DEFS.find((d) => d.id === id);
  const active = () => E.DEFS.filter((d) => state.on[d.id]);

  // ---------- glyphs: each defect drawn small on a black screen ----------
  const G = {
    line: '<path d="M0 16h40" stroke="#fff" stroke-width="1"/><path d="M22 16h9" stroke="#24ff68" stroke-width="1"/>',
    bands: '<path d="M25 0v26M27 0v26M28.5 0v26M31 0v18M33 0v26" stroke-width="1"/><path d="M25 0v26" stroke="#f33"/><path d="M27 0v26" stroke="#2f6"/><path d="M28.5 0v26" stroke="#36f"/><path d="M31 0v18" stroke="#fff"/><path d="M33 0v26" stroke="#f3f"/>',
    deadpx: '<rect x="9" y="7" width="2" height="2" fill="#f33"/><rect x="27" y="15" width="2" height="2" fill="#2f6"/><rect x="18" y="19" width="2" height="2" fill="#fff"/><rect x="31" y="6" width="2" height="2" fill="#36f"/>',
    crack: '<g stroke="#fff" stroke-width=".8" fill="none" opacity=".9"><path d="M26 10l-8-6M26 10l10-7M26 10l-14 9M26 10l7 16M26 10l14 6M26 10l-2 16M21 7l3 6 5-1"/></g><circle cx="26" cy="10" r="3" fill="#000"/>',
    pressure: '<circle cx="20" cy="13" r="9" fill="none" stroke="#ffd679" stroke-width="1.4" opacity=".7"/><circle cx="20" cy="13" r="6.5" fill="none" stroke="#6effc0" stroke-width="1.2" opacity=".6"/><circle cx="20" cy="13" r="4" fill="#5a3a7a" opacity=".6"/>',
    bleed: '<defs><radialGradient id="gb"><stop offset="0" stop-color="#fff3cf" stop-opacity=".8"/><stop offset="1" stop-color="#fff3cf" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="0" rx="14" ry="9" fill="url(#gb)"/><ellipse cx="40" cy="26" rx="16" ry="9" fill="url(#gb)"/><ellipse cx="40" cy="2" rx="8" ry="6" fill="url(#gb)"/>',
    burnin: '<rect x="6" y="5" width="20" height="13" fill="none" stroke="#c9a7c0" stroke-width="1" opacity=".55"/><rect x="0" y="21" width="40" height="5" fill="#c9a7c0" opacity=".4"/><rect x="11" y="9" width="20" height="13" fill="none" stroke="#fff" stroke-width="1"/>',
    blur: '<defs><filter id="gblur"><feGaussianBlur stdDeviation="1.1"/></filter></defs><g filter="url(#gblur)"><rect x="8" y="6" width="14" height="9" fill="#5b8cff"/><path d="M8 19h24M8 22h16" stroke="#fff" stroke-width="1.6"/></g>',
    pixel: '<rect x="8" y="6" width="5" height="5" fill="#5b8cff"/><rect x="13" y="6" width="5" height="5" fill="#8fb0ff"/><rect x="18" y="11" width="5" height="5" fill="#5b8cff"/><rect x="8" y="11" width="5" height="5" fill="#2b4fae"/><rect x="23" y="11" width="5" height="5" fill="#fff"/><rect x="13" y="16" width="5" height="5" fill="#fff"/><rect x="28" y="16" width="5" height="5" fill="#8fb0ff"/>',
    tint: '<rect width="40" height="26" fill="#e9e04a" opacity=".3"/><rect x="8" y="6" width="14" height="9" fill="#d7d23a"/><path d="M8 19h24M8 22h16" stroke="#fff6a0" stroke-width="1.6"/>',
    flicker: '<rect x="0" y="0" width="40" height="26" fill="#fff" opacity=".18"/><rect x="0" y="9" width="40" height="5" fill="#000"/><rect x="0" y="16" width="40" height="2" fill="#fff" opacity=".5"/>',
    dust: '<g fill="#e4e2de"><circle cx="8" cy="7" r="1.2"/><circle cx="25" cy="5" r=".8"/><circle cx="31" cy="18" r="1.6"/><circle cx="14" cy="19" r=".9"/><circle cx="20" cy="12" r=".6"/></g><path d="M3 22c2-1 3 1 5 0" stroke="#e4e2de" stroke-width=".6" fill="none"/>',
    activate: '<rect x="20" y="15" width="16" height="2.2" fill="#c4c4c4" opacity=".7"/><rect x="20" y="19" width="18" height="1.4" fill="#c4c4c4" opacity=".55"/>',
    bsod: '<rect width="40" height="26" fill="#0078d7"/><text x="5" y="12" fill="#fff" font-size="9" font-family="Segoe UI">:(</text><rect x="5" y="15" width="24" height="1.5" fill="#fff"/><rect x="5" y="18" width="18" height="1.5" fill="#fff"/><rect x="5" y="21" width="3" height="3" fill="#fff"/>',
    update: '<g fill="#fff"><circle cx="20" cy="7" r="1.3"/><circle cx="24.5" cy="9" r="1.3" opacity=".8"/><circle cx="26" cy="13.5" r="1.3" opacity=".6"/><circle cx="24" cy="18" r="1.3" opacity=".4"/></g><rect x="11" y="21" width="18" height="1.5" fill="#fff" opacity=".8"/>',
    freeze: '<rect x="4" y="4" width="22" height="15" fill="#2b5cf6" opacity=".55"/><rect x="0" y="22" width="40" height="4" fill="#fff" opacity=".2"/><path d="M30 9l5 9-2.4-.6L34 21l-1.4.6-1.3-3.6L29.5 19z" fill="#fff"/>',
  };
  const svg = (id) => `<svg viewBox="0 0 40 26" aria-hidden="true">${G[id] || ''}</svg>`;

  // ---------- preview ----------
  const screenEl = $('screen'), stage = $('stage'), layersEl = $('layers'), shotEl = $('shot');
  let info = null;
  let scale = 1;
  const mounts = new Map();

  function env() {
    return { W: info.W, H: info.H, dpr: Math.max(0.25, scale * devicePixelRatio), preview: true, shot: info.shot };
  }

  function fit() {
    if (!info) return;
    const preview = document.querySelector('.preview');
    const frame = $('frame');
    const chrome = $('note').offsetHeight + document.querySelector('.bar').offsetHeight + 34;
    const maxW = preview.clientWidth - 20, maxH = preview.clientHeight - chrome - 22;
    scale = Math.max(0.05, Math.min(maxW / info.W, maxH / info.H));
    screenEl.style.width = `${Math.round(info.W * scale)}px`;
    screenEl.style.height = `${Math.round(info.H * scale)}px`;
    frame.style.width = `${Math.round(info.W * scale) + 20}px`;
    stage.style.width = `${info.W}px`;
    stage.style.height = `${info.H}px`;
    stage.style.transform = `scale(${scale})`;
  }

  function unmount(id, fade) {
    const m = mounts.get(id);
    if (!m) return;
    mounts.delete(id);
    m.stop();
    if (fade && !reduced) m.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: EASE }).finished.then(() => m.el.remove());
    else m.el.remove();
  }

  // The signature: a new defect is written onto the preview by one refresh pass, top to bottom.
  function sweep(el) {
    if (reduced) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
    const ms = 340;
    el.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)' }], { duration: ms, easing: 'cubic-bezier(.4,0,.2,1)' });
    $('scan').animate(
      [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 1, transform: `translateY(${screenEl.clientHeight}px)`, offset: .96 }, { opacity: 0, transform: `translateY(${screenEl.clientHeight}px)` }],
      { duration: ms + 20, easing: 'cubic-bezier(.4,0,.2,1)' });
  }

  function mount(id, withSweep) {
    if (!info) return;
    unmount(id);
    const m = E.mountLayer(layersEl, id, state.opts[id], env());
    mounts.set(id, m);
    if (withSweep) sweep(m.el);
  }
  function remountAll() { for (const id of [...mounts.keys()]) unmount(id); active().forEach((d) => mount(d.id)); }

  // ---------- catalog ----------
  const catalog = $('catalog');
  const rows = {};

  function optionControl(d, opt) {
    const o = state.opts[d.id];
    const wrap = document.createElement('div');
    wrap.className = 'opt';
    const uid = `${d.id}-${opt.key}`;
    if (opt.type === 'range') {
      const fmt = (v) => `${String(v).replace('.', ',')}${opt.unit || ''}`;
      wrap.innerHTML = `<label for="${uid}">${opt.label}<output></output></label><input type="range" id="${uid}" min="${opt.min}" max="${opt.max}" step="${opt.step}">`;
      const input = wrap.querySelector('input'), out = wrap.querySelector('output');
      const paint = () => { out.textContent = fmt(o[opt.key]); input.style.setProperty('--fill', `${((o[opt.key] - opt.min) / (opt.max - opt.min)) * 100}%`); };
      input.value = o[opt.key]; paint();
      input.addEventListener('input', () => { o[opt.key] = Number(input.value); paint(); changed(d.id); });
    } else if (opt.type === 'choice') {
      wrap.innerHTML = `<div class="lbl" id="${uid}">${opt.label}</div>`;
      wrap.appendChild(segmented(opt.choices, o[opt.key], uid, (v) => { o[opt.key] = v; changed(d.id); }));
    } else if (opt.type === 'select') {
      wrap.innerHTML = `<div class="lbl" id="${uid}">${opt.label}</div>`;
      wrap.appendChild(segmented(opt.choices, o[opt.key], uid, (v) => { o[opt.key] = v; changed(d.id); }, true));
    } else if (opt.type === 'toggle') {
      wrap.className = 'opt inline';
      wrap.innerHTML = `<span class="lbl" id="${uid}">${opt.label}</span><label class="switch"><input type="checkbox" role="switch" aria-labelledby="${uid}"><span></span></label>`;
      const cb = wrap.querySelector('input');
      cb.checked = Boolean(o[opt.key]);
      cb.addEventListener('change', () => { o[opt.key] = cb.checked; changed(d.id); });
    } else if (opt.type === 'seed') {
      wrap.className = 'reroll';
      wrap.setAttribute('role', 'button');
      wrap.tabIndex = 0;
      wrap.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3h-3"/></svg>Neu verteilen';
      let turns = 0;
      const go = () => {
        o.seed = (Math.random() * 1e9) >>> 0;
        wrap.querySelector('svg').style.transform = `rotate(${++turns * 360}deg)`;
        changed(d.id, true);
      };
      wrap.addEventListener('click', go);
      wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    return wrap;
  }

  function segmented(choices, value, labelledBy, onPick, stacked = false) {
    const seg = document.createElement('div');
    seg.className = stacked ? 'seg stack' : 'seg';
    seg.setAttribute('role', 'radiogroup');
    if (labelledBy) seg.setAttribute('aria-labelledby', labelledBy);
    const thumb = document.createElement('i');
    thumb.className = 'thumb';
    seg.appendChild(thumb);
    const place = (b, animate) => {
      if (!animate) thumb.style.transition = 'none';
      if (stacked) { thumb.style.height = `${b.offsetHeight}px`; thumb.style.transform = `translateY(${b.offsetTop}px)`; }
      else { thumb.style.width = `${b.offsetWidth}px`; thumb.style.transform = `translateX(${b.offsetLeft}px)`; }
      if (!animate) requestAnimationFrame(() => { thumb.style.transition = ''; });
    };
    const buttons = choices.map(([v, l]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = l; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(v === value));
      b.tabIndex = v === value ? 0 : -1;
      b.addEventListener('click', () => {
        buttons.forEach((x) => { x.setAttribute('aria-checked', 'false'); x.tabIndex = -1; });
        b.setAttribute('aria-checked', 'true'); b.tabIndex = 0;
        place(b, true); onPick(v);
      });
      b.addEventListener('keydown', (e) => {
        const i = buttons.indexOf(b), n = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0;
        if (!n) return;
        const next = buttons[(i + n + buttons.length) % buttons.length];
        next.focus(); next.click();
      });
      seg.appendChild(b);
      return b;
    });
    const sync = () => { const b = buttons.find((x) => x.getAttribute('aria-checked') === 'true'); if (b && b.offsetHeight) place(b, false); };
    new ResizeObserver(sync).observe(seg);
    return seg;
  }

  function buildCatalog() {
    const groups = [...new Set(E.DEFS.map((d) => d.group))];
    for (const g of groups) {
      const sec = document.createElement('section');
      sec.className = 'group';
      sec.innerHTML = `<h2>${g}</h2>`;
      for (const d of E.DEFS.filter((x) => x.group === g)) {
        const row = document.createElement('div');
        row.className = `row${d.kind === 'screen' ? ' screen' : ''}`;
        row.innerHTML = `
          <div class="row-head">
            <button class="row-main" type="button" aria-expanded="false" aria-controls="o-${d.id}">
              <span class="glyph">${svg(d.id)}</span>
              <span class="txt"><b>${d.name}</b><small>${d.hint}</small></span>
            </button>
            <label class="switch"><input type="checkbox" role="switch" aria-label="${d.name} aktivieren"><span></span></label>
          </div>
          <div class="opts-wrap" id="o-${d.id}"><div class="opts"><div class="opts-in"></div></div></div>`;
        const inner = row.querySelector('.opts-in');
        if (d.kind === 'screen') {
          const w = document.createElement('p');
          w.className = 'warn-line';
          w.textContent = 'Deckt den ganzen Bildschirm ab und schluckt Klicks, bis Strg+Alt+Umschalt+E gedrückt wird.';
          inner.appendChild(w);
        }
        for (const opt of d.options) inner.appendChild(optionControl(d, opt));
        row.querySelector('.row-main').addEventListener('click', () => select(state.sel === d.id ? null : d.id));
        const cb = row.querySelector('.switch input');
        cb.addEventListener('change', () => toggle(d.id, cb.checked));
        rows[d.id] = { row, cb };
        sec.appendChild(row);
      }
      catalog.appendChild(sec);
    }
  }

  function select(id) {
    state.sel = id;
    for (const [k, r] of Object.entries(rows)) {
      r.row.classList.toggle('sel', k === id);
      r.row.querySelector('.row-main').setAttribute('aria-expanded', String(k === id));
    }
    save();
  }

  function toggle(id, on) {
    const d = def(id);
    if (on && d.kind === 'screen') { // only one full-screen scene at a time
      for (const other of E.DEFS) if (other.kind === 'screen' && other.id !== id && state.on[other.id]) toggle(other.id, false);
    }
    state.on[id] = on;
    rows[id].cb.checked = on;
    rows[id].row.classList.toggle('on', on);
    if (on) { mount(id, true); if (state.sel !== id) select(id); } else unmount(id, true);
    renderChips();
    save();
  }

  let pendingChange = new Set(), raf = 0;
  function changed(id, withSweep) {
    save();
    if (!state.on[id]) { toggle(id, true); return; } // touching a setting turns the defect on
    pendingChange.add(id);
    if (withSweep) { cancelAnimationFrame(raf); raf = 0; pendingChange.delete(id); mount(id, true); return; }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; pendingChange.forEach((x) => mount(x)); pendingChange.clear(); });
  }

  // ---------- bar ----------
  function renderChips() {
    const ul = $('chips');
    const want = active().map((d) => d.id);
    for (const li of [...ul.children]) if (!want.includes(li.dataset.id)) li.remove();
    for (const id of want) {
      if (ul.querySelector(`[data-id="${id}"]`)) continue;
      const d = def(id);
      const li = document.createElement('li');
      li.className = `chip${d.kind === 'screen' ? ' screen' : ''}`;
      li.dataset.id = id;
      li.innerHTML = `${d.name}<button type="button" aria-label="${d.name} entfernen">✕</button>`;
      li.querySelector('button').addEventListener('click', () => toggle(id, false));
      ul.appendChild(li);
    }
    [...ul.children].sort((a, b) => want.indexOf(a.dataset.id) - want.indexOf(b.dataset.id)).forEach((li) => ul.appendChild(li));
    const n = want.length;
    $('apply').disabled = n === 0 || !info;
    updateApplyLabel();
  }

  function updateApplyLabel() {
    const l = DELAYS.find(([v]) => v === state.delay);
    $('apply').textContent = state.delay ? `In ${l[1]} anwenden` : 'Jetzt anwenden';
  }

  $('delay').replaceWith(Object.assign(segmented(DELAYS, state.delay, null, (v) => { state.delay = v; updateApplyLabel(); save(); }), { id: 'delay', ariaLabel: 'Start' }));
  document.querySelector('.go .seg').classList.add('delay');

  // autostart: off, open the app, or show the last applied defect straight after logon
  const AUTO = [['off', 'Aus'], ['open', 'App öffnen'], ['apply', 'Fehler zeigen']];
  const layersNow = () => active().map((d) => ({ id: d.id, kind: d.kind, opts: state.opts[d.id] }));
  function renderAuto(mode) {
    const seg = segmented(AUTO, mode, 'auto-lbl', async (v) => {
      const r = await window.dropdown.setAutostart(v, layersNow());
      if (r.ok) toast(v === 'off' ? 'Autostart aus' : v === 'open' ? 'Dropdown startet mit Windows' : 'Nach der Anmeldung erscheint das aktuelle Fehlerbild');
      else { toast('Autostart braucht Administratorrechte'); renderAuto(r.mode); }
    });
    seg.id = 'auto';
    $('auto').replaceWith(seg);
  }
  window.dropdown.autostart().then(renderAuto);

  $('apply').addEventListener('click', async () => {
    const layers = layersNow();
    if (!layers.length) return;
    $('apply').disabled = true;
    // the preview switches off like a panel losing power: collapses to a line, then the window leaves
    if (!reduced) {
      await screenEl.animate([
        { transform: 'scale(1,1)', filter: 'brightness(1)' },
        { transform: 'scale(1,.008)', filter: 'brightness(2.2)', offset: .7 },
        { transform: 'scale(0,.008)', filter: 'brightness(3)' },
      ], { duration: 300, easing: 'cubic-bezier(.55,0,.75,.06)', fill: 'forwards' }).finished;
    }
    window.dropdown.apply({ layers, delay: state.delay });
  });

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.id);
    toast.id = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- updates: found and downloaded in the background, one click installs ----------
  const updBtn = $('upd'), updTxt = $('upd-txt');
  let upd = null;
  function renderUpdate(u) {
    const prev = upd?.state;
    upd = u;
    if (u.state === 'dev') { updBtn.hidden = true; return; }
    updBtn.hidden = false;
    const label = {
      idle: `Version ${u.version}`,
      checking: 'Suche nach Updates …',
      current: `Version ${u.version} ist aktuell`,
      downloading: `Update ${u.next || ''} wird geladen ${u.percent || 0} %`,
      ready: `Auf ${u.next} aktualisieren`,
      error: 'Update-Suche fehlgeschlagen, nochmal',
    }[u.state] || `Version ${u.version}`;
    updTxt.textContent = label;
    updBtn.dataset.state = u.state;
    updBtn.disabled = u.state === 'checking' || u.state === 'downloading';
    updBtn.style.setProperty('--p', String(u.state === 'downloading' ? (u.percent || 0) / 100 : u.state === 'ready' ? 1 : 0));
    updBtn.title = u.state === 'ready' ? 'Dropdown schließt sich kurz und startet in der neuen Version' : u.state === 'error' ? (u.error || '') : 'Nach Updates suchen';
    if (u.state === 'ready' && prev !== 'ready') {
      toast(`Version ${u.next} ist bereit`);
      if (!reduced) updBtn.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.04)', offset: .6 }, { transform: 'scale(1)' }], { duration: 420, easing: EASE });
    }
  }
  updBtn.addEventListener('click', () => {
    if (upd?.state === 'ready') { updTxt.textContent = 'Wird installiert …'; updBtn.disabled = true; window.dropdown.installUpdate(); }
    else window.dropdown.checkUpdate();
  });
  window.dropdown.onUpdate(renderUpdate);
  window.dropdown.update().then(renderUpdate);

  // ---------- data in ----------
  function useInfo(next) {
    info = next;
    if (info.shot) { shotEl.src = info.shot; stage.classList.remove('fallback'); $('note').classList.remove('warn'); $('note').textContent = 'Vorschau auf deinem aktuellen Bildschirm'; }
    else { shotEl.removeAttribute('src'); stage.classList.add('fallback'); $('note').classList.add('warn'); $('note').textContent = 'Bildschirm konnte nicht aufgenommen werden. Die Vorschau zeigt eine Ersatzfläche.'; }
    fit();
    remountAll();
    $('skeleton').classList.add('gone');
    renderChips();
  }

  window.dropdown.onShot((next) => {
    useInfo(next);
    screenEl.getAnimations().forEach((a) => a.cancel());
    if (!reduced) {
      screenEl.animate([
        { transform: 'scale(0,.008)', filter: 'brightness(3)' },
        { transform: 'scale(1,.008)', filter: 'brightness(2.2)', offset: .35 },
        { transform: 'scale(1,1)', filter: 'brightness(1)' },
      ], { duration: 420, easing: EASE });
    }
    toast('Fehlerbild beendet');
  });

  let resizeT = 0;
  addEventListener('resize', () => { fit(); clearTimeout(resizeT); resizeT = setTimeout(remountAll, 180); });

  buildCatalog();
  for (const d of E.DEFS) if (state.on[d.id]) { rows[d.id].cb.checked = true; rows[d.id].row.classList.add('on'); }
  select(state.sel);
  renderChips();
  window.dropdown.init().then(useInfo).catch(() => useInfo({ W: 1920, H: 1080, scale: 1, shot: null }));
})();
