/* Dropdown: all screen defects. Shared by the live preview and the fullscreen overlay.
   Every effect renders into an element that is exactly one screen large (env.W x env.H CSS px). */
(function (global) {
  'use strict';

  // ---------- helpers ----------
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const between = (r, a, b) => a + r() * (b - a);
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const snap = (v, dpr) => Math.round(v * dpr) / dpr;
  const live = (a, b) => a + Math.random() * (b - a);

  function canvas(el, env) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(env.W * env.dpr));
    c.height = Math.max(1, Math.round(env.H * env.dpr));
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    el.appendChild(c);
    const ctx = c.getContext('2d');
    ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
    return ctx;
  }

  // Runs a list of [state, ms] steps, then calls done. Returns a cancel function.
  function timers() {
    const ids = new Set();
    return {
      after(ms, fn) { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); },
      clear() { ids.forEach(clearTimeout); ids.clear(); },
    };
  }

  function div(parent, css, text) {
    const d = document.createElement('div');
    if (css) d.style.cssText = css;
    if (text != null) d.textContent = text;
    parent.appendChild(d);
    return d;
  }

  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }

  // Windows "progress ring": dots orbiting with the familiar slow-fast-slow rhythm.
  let styleDone = false;
  function ensureStyle() {
    if (styleDone || typeof document === 'undefined') return;
    styleDone = true;
    const s = document.createElement('style');
    s.textContent = `
.dd-ring{position:relative}
.dd-ring i{position:absolute;inset:0;opacity:0;animation:dd-orbit 5.5s infinite both}
.dd-ring i::before{content:'';position:absolute;left:50%;top:0;width:var(--dot);height:var(--dot);margin-left:calc(var(--dot) / -2);border-radius:50%;background:#fff}
.dd-ring i:nth-child(2){animation-delay:.24s}.dd-ring i:nth-child(3){animation-delay:.48s}
.dd-ring i:nth-child(4){animation-delay:.72s}.dd-ring i:nth-child(5){animation-delay:.96s}.dd-ring i:nth-child(6){animation-delay:1.2s}
@keyframes dd-orbit{
0%{transform:rotate(225deg);opacity:1;animation-timing-function:ease-out}
7%{transform:rotate(345deg);animation-timing-function:linear}
30%{transform:rotate(455deg);animation-timing-function:ease-in-out}
39%{transform:rotate(690deg);animation-timing-function:linear}
70%{transform:rotate(815deg);opacity:1;animation-timing-function:ease-out}
75%{transform:rotate(945deg);animation-timing-function:ease-out}
76%{transform:rotate(945deg);opacity:0}
100%{transform:rotate(945deg);opacity:0}}`;
    document.head.appendChild(s);
  }
  function ring(parent, size, css) {
    ensureStyle();
    const r = div(parent, `width:${size}px;height:${size}px;--dot:${Math.max(2, size * 0.1)}px;${css || ''}`);
    r.className = 'dd-ring';
    r.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
    return r;
  }

  // A real QR code (version 2-M) that opens https://benjaminberger.at; regenerate with the qrcode npm package if the URL changes.
  const QR_ROWS = [
    '1111111000000000101111111',
    '1000001001001011001000001',
    '1011101011100010001011101',
    '1011101010100111001011101',
    '1011101011101010101011101',
    '1000001011100101001000001',
    '1111111010101010101111111',
    '0000000011011000100000000',
    '1011111000101110001111100',
    '0011110110011000100100010',
    '1111001100000111111011011',
    '1000110010001011011000001',
    '1011111011111110011010111',
    '1000100101000000100101010',
    '1010001000111011110111011',
    '1001000011110011100110001',
    '1000001100011110111110100',
    '0000000011001011100011000',
    '1111111000001100101010111',
    '1000001011100000100011011',
    '1011101010000101111110100',
    '1011101011010100011011111',
    '1011101011000111000001101',
    '1000001001101001100111001',
    '1111111011101110000111111',
  ];
  const qrMatrix = () => QR_ROWS.map((row) => [...row].map(Number));

  // ---------- definitions (drive the settings UI) ----------
  const SEED = { key: 'seed', type: 'seed', label: 'Variante' };
  const LANG = { key: 'lang', type: 'choice', label: 'Sprache', choices: [['de', 'Deutsch'], ['en', 'Englisch']], def: 'de' };

  const DEFS = [
    { id: 'line', group: 'Panel', kind: 'overlay', name: 'Pixel-Linie', hint: 'Dünner Strich quer übers Panel, blitzt manchmal grün',
      options: [
        { key: 'color', type: 'choice', label: 'Farbe', choices: [['flick', 'Blitzt grün'], ['white', 'Weiß'], ['green', 'Grün'], ['magenta', 'Magenta']], def: 'flick' },
        { key: 'dir', type: 'choice', label: 'Richtung', choices: [['h', 'Waagrecht'], ['v', 'Senkrecht']], def: 'h' },
        { key: 'pos', type: 'range', label: 'Position', min: 1, max: 99, step: 0.5, unit: ' %', def: 63.5 },
        { key: 'width', type: 'range', label: 'Stärke', min: 1, max: 4, step: 1, unit: ' px', def: 1 },
        { key: 'span', type: 'choice', label: 'Länge', choices: [['full', 'Durchgehend'], ['part', 'Abgebrochen']], def: 'full' },
        SEED] },
    { id: 'bands', group: 'Panel', kind: 'overlay', name: 'Farbstreifen', hint: 'Bündel senkrechter bunter Linien vom Panelkabel',
      options: [
        { key: 'count', type: 'range', label: 'Anzahl', min: 2, max: 60, step: 1, def: 4 },
        { key: 'pos', type: 'range', label: 'Position', min: 1, max: 99, step: 0.5, unit: ' %', def: 71 },
        { key: 'spread', type: 'range', label: 'Breite', min: 4, max: 600, step: 2, unit: ' px', def: 22 },
        { key: 'palette', type: 'choice', label: 'Farben', choices: [['rgb', 'Bunt'], ['mono', 'Weiß und Schwarz']], def: 'rgb' },
        SEED] },
    { id: 'deadpx', group: 'Panel', kind: 'overlay', name: 'Pixelfehler', hint: 'Tote und hängende Pixel, einzeln oder als Nest',
      options: [
        { key: 'count', type: 'range', label: 'Anzahl', min: 1, max: 60, step: 1, def: 3 },
        { key: 'type', type: 'choice', label: 'Art', choices: [['mix', 'Gemischt'], ['dead', 'Schwarz'], ['stuck', 'Farbig'], ['bright', 'Weiß']], def: 'mix' },
        { key: 'cluster', type: 'toggle', label: 'Als Nest', def: false },
        SEED] },
    { id: 'crack', group: 'Panel', kind: 'overlay', name: 'Displaybruch', hint: 'Gesprungenes Glas mit auslaufendem Flüssigkristall',
      options: [
        { key: 'x', type: 'range', label: 'Waagrecht', min: 0, max: 100, step: 1, unit: ' %', def: 74 },
        { key: 'y', type: 'range', label: 'Senkrecht', min: 0, max: 100, step: 1, unit: ' %', def: 30 },
        { key: 'size', type: 'range', label: 'Größe', min: 0.4, max: 2.2, step: 0.1, unit: '×', def: 0.7 },
        { key: 'ink', type: 'toggle', label: 'Schwarzer Fleck', def: true },
        { key: 'lines', type: 'toggle', label: 'Farblinien', def: false },
        SEED] },
    { id: 'pressure', group: 'Panel', kind: 'overlay', name: 'Druckstelle', hint: 'Schillernder Fleck, wo jemand aufs Panel gedrückt hat',
      options: [
        { key: 'x', type: 'range', label: 'Waagrecht', min: 0, max: 100, step: 1, unit: ' %', def: 36 },
        { key: 'y', type: 'range', label: 'Senkrecht', min: 0, max: 100, step: 1, unit: ' %', def: 52 },
        { key: 'size', type: 'range', label: 'Größe', min: 40, max: 600, step: 5, unit: ' px', def: 150 },
        { key: 'strength', type: 'range', label: 'Stärke', min: 10, max: 100, step: 1, unit: ' %', def: 35 },
        SEED] },
    { id: 'bleed', group: 'Panel', kind: 'overlay', name: 'Lichthöfe', hint: 'Hintergrundbeleuchtung blutet an den Rändern durch',
      options: [
        { key: 'amount', type: 'range', label: 'Stärke', min: 5, max: 100, step: 1, unit: ' %', def: 30 },
        { key: 'tone', type: 'choice', label: 'Ton', choices: [['warm', 'Warm'], ['cold', 'Kalt']], def: 'warm' },
        SEED] },
    { id: 'burnin', group: 'Panel', kind: 'overlay', name: 'Eingebrannt', hint: 'Geisterbild vom jetzigen Bildschirm bleibt stehen',
      options: [
        { key: 'amount', type: 'range', label: 'Deutlichkeit', min: 2, max: 40, step: 1, unit: ' %', def: 7 },
        { key: 'area', type: 'choice', label: 'Bereich', choices: [['all', 'Ganzer Bildschirm'], ['taskbar', 'Vor allem Taskleiste']], def: 'taskbar' }] },
    { id: 'flicker', group: 'Panel', kind: 'overlay', name: 'Flackern', hint: 'Bild zuckt kurz dunkel, manchmal mit Bildriss',
      options: [
        { key: 'rate', type: 'choice', label: 'Häufigkeit', choices: [['rare', 'Selten'], ['mid', 'Ab und zu'], ['often', 'Oft']], def: 'rare' },
        { key: 'strength', type: 'range', label: 'Stärke', min: 10, max: 95, step: 1, unit: ' %', def: 40 },
        { key: 'tear', type: 'toggle', label: 'Bildriss', def: true }] },

    { id: 'blur', group: 'Bildsignal', kind: 'overlay', live: true, name: 'Unscharf', hint: 'Alles leicht verschwommen, wie bei falscher Auflösung',
      options: [{ key: 'amount', type: 'range', label: 'Stärke', min: 0.3, max: 6, step: 0.1, unit: ' px', def: 1.1 }] },
    { id: 'pixel', group: 'Bildsignal', kind: 'overlay', live: true, name: 'Pixelig', hint: 'Grobe Pixel, als käme das Bild in zu kleiner Auflösung',
      options: [
        { key: 'size', type: 'range', label: 'Pixelgröße', min: 2, max: 24, step: 1, unit: ' px', def: 3 },
        { key: 'look', type: 'choice', label: 'Art', choices: [['soft', 'Weich hochskaliert'], ['hard', 'Kantig']], def: 'soft' }] },
    { id: 'tint', group: 'Bildsignal', kind: 'overlay', live: true, name: 'Farbstich', hint: 'Eine Grundfarbe fehlt, wie bei einem lockeren Kabel',
      options: [
        { key: 'color', type: 'choice', label: 'Stich', choices: [['yellow', 'Gelb'], ['cyan', 'Türkis'], ['magenta', 'Magenta'], ['green', 'Grün']], def: 'yellow' },
        { key: 'amount', type: 'range', label: 'Stärke', min: 10, max: 100, step: 1, unit: ' %', def: 40 }] },

    { id: 'dust', group: 'Auf dem Glas', kind: 'overlay', name: 'Staub', hint: 'Staubkörner und Fusseln auf dem Glas',
      options: [
        { key: 'count', type: 'range', label: 'Anzahl', min: 1, max: 150, step: 1, def: 9 },
        { key: 'grain', type: 'choice', label: 'Körnung', choices: [['fine', 'Fein'], ['mid', 'Mittel'], ['coarse', 'Grob']], def: 'mid' },
        { key: 'fibers', type: 'toggle', label: 'Fusseln', def: true },
        SEED] },

    { id: 'activate', group: 'Windows', kind: 'overlay', name: 'Nicht aktiviert', hint: 'Wasserzeichen „Windows aktivieren“ unten rechts',
      options: [LANG] },
    { id: 'bsod', group: 'Windows', kind: 'screen', name: 'Bluescreen', hint: 'Absturz, Neustarts und am Ende die automatische Reparatur',
      options: [
        { key: 'style', type: 'choice', label: 'Aussehen', choices: [['classic', 'Blau mit :('], ['new', 'Schwarz, neu']], def: 'classic' },
        LANG,
        { key: 'code', type: 'select', label: 'Stoppcode', choices: [
          ['CRITICAL_PROCESS_DIED', 'CRITICAL_PROCESS_DIED'], ['IRQL_NOT_LESS_OR_EQUAL', 'IRQL_NOT_LESS_OR_EQUAL'],
          ['SYSTEM_SERVICE_EXCEPTION', 'SYSTEM_SERVICE_EXCEPTION'], ['PAGE_FAULT_IN_NONPAGED_AREA', 'PAGE_FAULT_IN_NONPAGED_AREA'],
          ['DPC_WATCHDOG_VIOLATION', 'DPC_WATCHDOG_VIOLATION'], ['MEMORY_MANAGEMENT', 'MEMORY_MANAGEMENT'],
          ['KMODE_EXCEPTION_NOT_HANDLED', 'KMODE_EXCEPTION_NOT_HANDLED'], ['VIDEO_TDR_FAILURE', 'VIDEO_TDR_FAILURE']], def: 'CRITICAL_PROCESS_DIED' },
        { key: 'after', type: 'choice', label: 'Danach', choices: [['stay', 'Bleibt stehen'], ['loop', 'Neustartschleife'], ['repair', 'Bis zur Reparatur']], def: 'repair' },
        SEED] },
    { id: 'update', group: 'Windows', kind: 'screen', name: 'Updates', hint: '„Arbeiten an Updates“ mit Neustarts zwischendurch',
      options: [
        { key: 'style', type: 'choice', label: 'Version', choices: [['win11', 'Windows 11'], ['win10', 'Windows 10']], def: 'win11' },
        LANG,
        { key: 'start', type: 'range', label: 'Startwert', min: 0, max: 95, step: 1, unit: ' %', def: 12 },
        { key: 'flow', type: 'choice', label: 'Verlauf', choices: [['restart', 'Mit Neustarts'], ['stuck', 'Hängt bei 99 %'], ['undo', 'Scheitert am Ende']], def: 'restart' }] },
    { id: 'freeze', group: 'Windows', kind: 'screen', name: 'Eingefroren', hint: 'Bild bleibt stehen, Klicks bewirken nichts',
      options: [{ key: 'pointer', type: 'choice', label: 'Mauszeiger', choices: [['normal', 'Normal'], ['busy', 'Ladekreis'], ['hidden', 'Weg']], def: 'busy' }] },
  ];

  function defaults(id) {
    const d = DEFS.find((x) => x.id === id);
    const o = {};
    for (const opt of d.options) o[opt.key] = opt.type === 'seed' ? (Math.random() * 1e9) >>> 0 : opt.def;
    return o;
  }

  // ---------- renderers ----------
  const R = {};

  R.line = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const px = 1 / env.dpr;
    const h = o.dir === 'h';
    const len = h ? env.W : env.H;
    const p = snap(((h ? env.H : env.W) * o.pos) / 100, env.dpr);
    const w = o.width * px;
    let a = 0, b = len;
    if (o.span === 'part') { if (r() < 0.5) a = between(r, len * 0.05, len * 0.4); b = between(r, len * 0.55, len); }
    const segs = [];
    for (let x = a; x < b; x += between(r, 6, 70)) segs.push([x, 0.84 + r() * 0.16]);
    const COL = { white: '255,255,255', green: '36,255,104', magenta: '255,46,236' };
    const draw = (col, k) => {
      ctx.clearRect(0, 0, env.W, env.H);
      if (!k) return;
      segs.forEach(([x0, al], i) => {
        const x1 = i + 1 < segs.length ? segs[i + 1][0] : b;
        ctx.fillStyle = `rgba(${col},${al * k})`;
        if (h) ctx.fillRect(x0, p, x1 - x0, w); else ctx.fillRect(p, x0, w, x1 - x0);
        ctx.fillStyle = `rgba(${col},${0.07 * k})`; // faint spill into the neighbour rows
        if (h) { ctx.fillRect(x0, p - px, x1 - x0, px); ctx.fillRect(x0, p + w, x1 - x0, px); }
        else { ctx.fillRect(p - px, x0, px, x1 - x0); ctx.fillRect(p + w, x0, px, x1 - x0); }
      });
    };
    const base = o.color === 'flick' ? 'white' : o.color;
    draw(COL[base], 1);
    const t = timers();
    const burst = () => {
      const seq = [];
      if (o.color === 'flick') {
        if (Math.random() < 0.22) seq.push(['green', live(1400, 6500)]);
        else for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) seq.push(['green', live(40, 280)], ['white', live(30, 200)]);
      }
      if (Math.random() < 0.18) seq.push(['off', live(30, 110)]);
      if (Math.random() < 0.12) seq.push(['dim', live(200, 900)]);
      const run = (i) => {
        if (i >= seq.length) { draw(COL[base], 1); return t.after(live(2500, 14000), burst); }
        const [s, ms] = seq[i];
        if (s === 'off') draw(COL[base], 0); else if (s === 'dim') draw(COL[base], 0.55); else draw(COL[s], 1);
        t.after(ms, () => run(i + 1));
      };
      run(0);
    };
    t.after(live(900, 4000), burst);
    return t.clear;
  };

  R.bands = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const px = 1 / env.dpr;
    const cx = (env.W * o.pos) / 100;
    const cols = o.palette === 'rgb'
      ? ['255,0,0', '0,255,0', '0,90,255', '255,255,255', '255,0,255', '0,255,255', '255,255,0', '0,0,0']
      : ['255,255,255', '255,255,255', '0,0,0', '200,200,200'];
    const lines = [];
    for (let i = 0; i < o.count; i++) {
      const partial = r() < 0.18;
      lines.push({
        x: snap(cx + (r() - 0.5) * o.spread, env.dpr), w: (r() < 0.22 ? 2 : 1) * px, c: pick(r, cols), a: 0.78 + r() * 0.22,
        y0: partial && r() < 0.5 ? between(r, 0, env.H * 0.6) : 0, y1: partial ? between(r, env.H * 0.4, env.H) : env.H,
      });
    }
    const draw = () => {
      ctx.clearRect(0, 0, env.W, env.H);
      for (const l of lines) { ctx.fillStyle = `rgba(${l.c},${l.a})`; ctx.fillRect(l.x, l.y0, l.w, l.y1 - l.y0); }
    };
    draw();
    const t = timers();
    const shimmer = () => {
      const l = lines[Math.floor(Math.random() * lines.length)];
      const keep = l.a; l.a = Math.random() < 0.5 ? 0.25 : 1; draw();
      t.after(live(60, 500), () => { l.a = keep; draw(); t.after(live(700, 4000), shimmer); });
    };
    t.after(1200, shimmer);
    return t.clear;
  };

  R.deadpx = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const px = 1 / env.dpr;
    const size = env.preview ? px * 3 : px; // keep them findable in the small preview
    const cx = between(r, env.W * 0.15, env.W * 0.85), cy = between(r, env.H * 0.15, env.H * 0.85);
    const types = { dead: ['0,0,0'], stuck: ['255,0,0', '0,255,0', '0,80,255'], bright: ['255,255,255'] };
    for (let i = 0; i < o.count; i++) {
      const set = o.type === 'mix' ? pick(r, [types.dead, types.stuck, types.stuck, types.bright]) : types[o.type];
      const x = o.cluster ? cx + (r() - 0.5) * 18 * Math.sqrt(o.count) : between(r, 4, env.W - 4);
      const y = o.cluster ? cy + (r() - 0.5) * 14 * Math.sqrt(o.count) : between(r, 4, env.H - 4);
      ctx.fillStyle = `rgb(${pick(r, set)})`;
      const big = r() < 0.12 ? 2 : 1;
      ctx.fillRect(snap(x, env.dpr), snap(y, env.dpr), size * big, size * (r() < 0.5 ? big : 1));
    }
    return null;
  };

  R.crack = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const px = 1 / env.dpr;
    const ix = (env.W * o.x) / 100, iy = (env.H * o.y) / 100, S = o.size;
    const r0 = 38 * S * between(r, 0.8, 1.2);

    // liquid crystal leaking out: black, irregular, with an oily rim
    if (o.ink) {
      // smooth irregular outline: a few low-frequency waves, never spiky
      const blob = (bx, by, rad) => {
        const ph = [r() * 6.3, r() * 6.3, r() * 6.3], sq = between(r, 0.75, 1);
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
          const ang = (i / 64) * Math.PI * 2;
          const rr = rad * (1 + 0.2 * Math.sin(3 * ang + ph[0]) + 0.12 * Math.sin(5 * ang + ph[1]) + 0.06 * Math.sin(11 * ang + ph[2]));
          const X = bx + Math.cos(ang) * rr, Y = by + Math.sin(ang) * rr * sq;
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        }
        ctx.closePath();
      };
      ctx.save();
      ctx.filter = `blur(${Math.max(2, 7 * S)}px)`;
      blob(ix, iy, r0 * 1.35, 26); ctx.fillStyle = 'rgba(18,16,14,.45)'; ctx.fill();
      ctx.filter = `blur(${Math.max(0.8, 2 * S)}px)`;
      blob(ix, iy, r0 * 0.85, 26); ctx.fillStyle = 'rgba(2,2,3,.96)'; ctx.fill();
      for (let i = 0; i < 3; i++) {
        const ang = r() * Math.PI * 2, d = r0 * between(r, 0.6, 1.1);
        blob(ix + Math.cos(ang) * d, iy + Math.sin(ang) * d, r0 * between(r, 0.15, 0.35), 12); ctx.fill();
      }
      ctx.restore();
    }

    // dead columns and rows running out of the impact
    if (o.lines) {
      const cols = ['255,255,255', '255,40,230', '0,255,255', '40,255,90', '0,0,0', '255,240,0'];
      const n = 3 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const x = snap(ix + (r() - 0.5) * r0 * 2.2, env.dpr);
        const down = r() < 0.65;
        ctx.fillStyle = `rgba(${pick(r, cols)},${between(r, 0.7, 1)})`;
        ctx.fillRect(x, down ? iy : 0, px * (r() < 0.3 ? 2 : 1), down ? env.H - iy : r() < 0.5 ? iy : env.H);
      }
      if (r() < 0.7) {
        ctx.fillStyle = `rgba(${pick(r, cols)},.9)`;
        ctx.fillRect(r() < 0.5 ? 0 : ix, snap(iy + (r() - 0.5) * r0, env.dpr), r() < 0.5 ? env.W : env.W - ix, px);
      }
    }

    // glass: radial cracks with branches, rings connecting them, crushed centre
    const cracks = [];
    const grow = (x, y, ang, len, depth) => {
      const pts = [[x, y]];
      let d = 0;
      while (d < len) {
        const step = between(r, 6, 26);
        ang += (r() - 0.5) * 0.32;
        x += Math.cos(ang) * step; y += Math.sin(ang) * step; d += step;
        pts.push([x, y]);
        if (depth < 2 && r() < 0.06) grow(x, y, ang + (r() < 0.5 ? -1 : 1) * between(r, 0.35, 0.9), (len - d) * between(r, 0.2, 0.6), depth + 1);
        if (x < -20 || y < -20 || x > env.W + 20 || y > env.H + 20) break;
      }
      cracks.push(pts);
    };
    const radials = [];
    const nr = 7 + Math.floor(r() * 6);
    for (let i = 0; i < nr; i++) {
      const ang = (i / nr) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const len = (r() < 0.18 ? between(r, 500, 1100) : between(r, 90, 380)) * S;
      radials.push(ang);
      grow(ix + Math.cos(ang) * r0 * 0.2, iy + Math.sin(ang) * r0 * 0.2, ang, len, 0);
    }
    radials.sort((a, b) => a - b);
    for (let i = 0; i < radials.length; i++) {
      const a1 = radials[i], a2 = radials[(i + 1) % radials.length] + (i + 1 === radials.length ? Math.PI * 2 : 0);
      const rin = r0 * 0.2, rout = r0 * between(r, 1.1, 2.6);
      ctx.beginPath();
      for (let s = 0; s <= 6; s++) { const a = a1 + ((a2 - a1) * s) / 6; ctx.lineTo(ix + Math.cos(a) * rout, iy + Math.sin(a) * rout); }
      for (let s = 6; s >= 0; s--) { const a = a1 + ((a2 - a1) * s) / 6; ctx.lineTo(ix + Math.cos(a) * rin, iy + Math.sin(a) * rin); }
      ctx.closePath();
      ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${between(r, 0.025, 0.08)})` : `rgba(0,0,0,${between(r, 0.03, 0.1)})`;
      ctx.fill();
    }
    for (const k of [1.3, 2.2, 3.6, 5.4]) {
      for (let i = 0; i < radials.length; i++) {
        if (r() < 0.4 + k * 0.06) continue;
        const a1 = radials[i], a2 = radials[(i + 1) % radials.length] + (i + 1 === radials.length ? Math.PI * 2 : 0);
        const rad = r0 * k * between(r, 0.85, 1.15), pts = [];
        for (let s = 0; s <= 6; s++) {
          const a = a1 + ((a2 - a1) * s) / 6, rr = rad * between(r, 0.92, 1.08);
          pts.push([ix + Math.cos(a) * rr, iy + Math.sin(a) * rr]);
        }
        cracks.push(pts);
      }
    }
    for (let i = 0; i < 18 * S; i++) {
      const a = r() * Math.PI * 2, d = r() * r0 * 0.9, l = between(r, 4, 18) * S;
      const x = ix + Math.cos(a) * d, y = iy + Math.sin(a) * d, b = a + (r() - 0.5) * 2;
      cracks.push([[x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]]);
    }
    const stroke = (pts, style, w, dx, dy) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.stroke();
    };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const c of cracks) stroke(c, 'rgba(0,0,0,.28)', 1.1, 0.7, 0.8);  // shadow side of the fracture
    for (const c of cracks) stroke(c, `rgba(255,255,255,${between(r, 0.28, 0.45)})`, 0.7, 0, 0); // light caught in the edge
    for (const c of cracks) {
      if (r() > 0.22) continue;
      const [gx, gy] = c[Math.floor(r() * c.length)], gr = between(r, 1.2, 3.2);
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, `rgba(255,255,255,${between(r, 0.55, 0.95)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }
    for (let i = 0; i < 70 * S; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 1.6) * r0 * 1.4;
      ctx.fillStyle = `rgba(255,255,255,${between(r, 0.15, 0.6)})`;
      ctx.fillRect(ix + Math.cos(a) * d, iy + Math.sin(a) * d, px * (r() < 0.2 ? 2 : 1), px);
    }
    return null;
  };

  R.pressure = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const k = o.strength / 100;
    const cx = (env.W * o.x) / 100, cy = (env.H * o.y) / 100;
    const spot = (x, y, R, rot, sq, a) => {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, sq);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, `rgba(0,0,0,${0.32 * a})`);
      g.addColorStop(0.3, `rgba(20,0,30,${0.18 * a})`);
      g.addColorStop(0.5, `rgba(255,214,120,${0.16 * a})`);
      g.addColorStop(0.6, `rgba(110,255,190,${0.13 * a})`);
      g.addColorStop(0.7, `rgba(110,130,255,${0.14 * a})`);
      g.addColorStop(0.82, `rgba(255,110,210,${0.08 * a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    ctx.filter = 'blur(2px)';
    spot(cx, cy, o.size, r() * Math.PI, between(r, 0.7, 0.95), k);
    for (let i = 0; i < 2; i++) {
      const a = r() * Math.PI * 2;
      spot(cx + Math.cos(a) * o.size * 0.45, cy + Math.sin(a) * o.size * 0.45, o.size * between(r, 0.35, 0.6), r() * Math.PI, between(r, 0.6, 1), k * 0.7);
    }
    return null;
  };

  R.bleed = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const a = (o.amount / 100) * 0.32;
    const col = o.tone === 'warm' ? '255,240,205' : '215,230,255';
    const spots = [[0, 0], [env.W, 0], [0, env.H], [env.W, env.H]];
    for (let i = 0; i < 3; i++) spots.push(r() < 0.5 ? [between(r, 0.15, 0.85) * env.W, r() < 0.5 ? 0 : env.H] : [r() < 0.5 ? 0 : env.W, between(r, 0.2, 0.8) * env.H]);
    for (const [x, y] of spots) {
      if (r() < 0.25) continue;
      const R0 = between(r, 0.12, 0.3) * Math.max(env.W, env.H);
      ctx.save();
      ctx.translate(x, y);
      const onSide = x === 0 || x === env.W;
      ctx.scale(onSide ? 0.45 : 1, onSide ? 1 : 0.45);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R0);
      const s = a * between(r, 0.5, 1);
      g.addColorStop(0, `rgba(${col},${s})`); g.addColorStop(0.35, `rgba(${col},${s * 0.45})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.fillRect(-R0, -R0, R0 * 2, R0 * 2);
      ctx.restore();
    }
    return null;
  };

  R.burnin = (el, o, env) => {
    if (!env.shot) return null;
    const ctx = canvas(el, env);
    let dead = false;
    loadImage(env.shot).then((img) => {
      if (dead) return;
      // the preview background is the same image, so shift the ghost to make it visible there
      const dx = env.preview ? env.W * 0.05 : 0, dy = env.preview ? env.H * 0.08 : 0;
      const a = o.amount / 100;
      ctx.filter = 'grayscale(1) contrast(1.4) blur(0.7px)';
      if (o.area === 'taskbar') {
        ctx.globalAlpha = a * 0.35; ctx.drawImage(img, dx, dy, env.W, env.H);
        const bh = env.H * 0.06, sy = img.height * (1 - 0.06);
        ctx.globalAlpha = Math.min(1, a * 1.8);
        ctx.drawImage(img, 0, sy, img.width, img.height - sy, dx, env.H - bh - dy * 4, env.W, bh);
      } else {
        ctx.globalAlpha = a; ctx.drawImage(img, dx, dy, env.W, env.H);
      }
      ctx.filter = 'none'; ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,170,215,.22)'; // retention ghosts drift magenta
      ctx.fillRect(0, 0, env.W, env.H);
    }).catch(() => {});
    return () => { dead = true; };
  };

  R.flicker = (el, o, env) => {
    const shade = div(el, 'position:absolute;inset:0;background:#000;opacity:0');
    const tear = div(el, 'position:absolute;left:0;right:0;opacity:0');
    const t = timers();
    const k = o.strength / 100;
    const gap = { rare: [12000, 40000], mid: [3000, 12000], often: [500, 3500] }[o.rate];
    const flash = () => {
      const frames = [];
      for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) frames.push([live(0.3, 1) * k, live(16, 60)], [0, live(16, 90)]);
      if (o.tear && Math.random() < 0.35) {
        const hgt = live(20, 160) / (env.preview ? 1 : 1);
        tear.style.top = `${live(0, env.H - hgt)}px`; tear.style.height = `${hgt}px`;
        const top = parseFloat(tear.style.top), dx = (Math.random() < 0.5 ? -1 : 1) * live(12, 90);
        tear.style.background = env.shot && Math.random() < 0.75
          ? `#000 url("${env.shot}") ${dx}px ${-top}px/${env.W}px ${env.H}px no-repeat`
          : Math.random() < 0.5 ? 'rgba(0,0,0,.85)' : 'rgba(255,255,255,.16)';
        tear.style.opacity = '1';
        t.after(live(30, 120), () => { tear.style.opacity = '0'; });
      }
      const run = (i) => {
        if (i >= frames.length) { shade.style.opacity = '0'; return t.after(live(gap[0], gap[1]), flash); }
        shade.style.opacity = String(frames[i][0]);
        t.after(frames[i][1], () => run(i + 1));
      };
      run(0);
    };
    t.after(env.preview ? 700 : live(gap[0], gap[1]), flash);
    return t.clear;
  };

  R.dust = (el, o, env) => {
    const ctx = canvas(el, env);
    const r = rng(o.seed);
    const g = { fine: 1.6, mid: 2.6, coarse: 4.2 }[o.grain];
    for (let i = 0; i < o.count; i++) {
      const x = between(r, 0, env.W), y = between(r, 0, env.H);
      if (o.fibers && r() < 0.16) {
        let ang = r() * Math.PI * 2, X = x, Y = y;
        ctx.beginPath(); ctx.moveTo(X, Y);
        for (let d = 0, L = between(r, 8, 34); d < L; d += 1.5) { ang += (r() - 0.5) * 0.5; X += Math.cos(ang) * 1.5; Y += Math.sin(ang) * 1.5; ctx.lineTo(X, Y); }
        ctx.strokeStyle = `rgba(${r() < 0.5 ? '205,205,205' : '90,88,86'},.7)`; ctx.lineWidth = 0.55; ctx.stroke();
        continue;
      }
      const s = 0.5 + Math.pow(r(), 3) * g;
      const light = r() < 0.65;
      ctx.save();
      ctx.filter = `blur(${0.25 + s * 0.12}px)`;
      ctx.beginPath();
      const pts = 5 + Math.floor(r() * 4);
      for (let p = 0; p <= pts; p++) {
        const a = (p / pts) * Math.PI * 2, rr = s * between(r, 0.6, 1.2);
        p ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = light ? `rgba(228,226,222,${between(r, 0.55, 0.9)})` : `rgba(60,56,52,${between(r, 0.5, 0.85)})`;
      ctx.fill();
      ctx.restore();
    }
    return null;
  };

  // ---------- live picture: blur, pixel and tint share one copy of the screen ----------
  // Live it is a screen capture (the overlay window is excluded from capture), in the preview the screenshot.
  function surface(container, env) {
    if (container.__dd) return container.__dd;
    const host = div(container, 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1');
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(env.W * env.dpr)); cv.height = Math.max(1, Math.round(env.H * env.dpr));
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    host.appendChild(cv);
    const ctx = cv.getContext('2d'), small = document.createElement('canvas'), sctx = small.getContext('2d');
    const parts = new Map();
    let src = null, stream = null, dead = false;

    function paint() {
      if (!src || dead) return;
      const W = cv.width, H = cv.height;
      let px = 1, smooth = true, blur = 0, tint = [1, 1, 1];
      for (const p of parts.values()) {
        if (p.pixel) { px = p.pixel * env.dpr; smooth = p.smooth; }
        if (p.blur) blur += p.blur;
        if (p.tint) tint = tint.map((v, i) => v * p.tint[i]);
      }
      if (px > 1) {
        const w = Math.max(1, Math.round(W / px)), h = Math.max(1, Math.round(H / px));
        if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
        sctx.drawImage(src, 0, 0, w, h);
        ctx.imageSmoothingEnabled = smooth;
        ctx.drawImage(small, 0, 0, W, H);
      } else ctx.drawImage(src, 0, 0, W, H);
      if (tint.some((v) => v < 1)) { // multiplying with a colour removes part of one channel, like a loose pin
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgb(${tint.map((v) => Math.round(v * 255)).join(',')})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }
      cv.style.filter = blur ? `blur(${blur}px)` : '';
      // blur fades out at the canvas edge; growing it slightly keeps the edges covered
      cv.style.transform = blur ? `scale(${1 + (4 * blur) / env.W}, ${1 + (4 * blur) / env.H})` : '';
    }

    if (env.preview) {
      if (env.shot) loadImage(env.shot).then((img) => { src = img; paint(); }).catch(() => {});
    } else if (env.sourceId && navigator.mediaDevices) {
      navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: {
        chromeMediaSource: 'desktop', chromeMediaSourceId: env.sourceId,
        maxWidth: cv.width, maxHeight: cv.height, maxFrameRate: 60 } } }).then((s) => {
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = document.createElement('video');
        v.muted = true; v.srcObject = s;
        const frame = () => { if (dead) return; paint(); v.requestVideoFrameCallback(frame); };
        v.play().then(() => { src = v; v.requestVideoFrameCallback(frame); });
      }).catch((e) => console.error('[Dropdown] screen capture failed', e));
    }

    return (container.__dd = {
      set(id, p) { parts.set(id, p); paint(); },
      drop(id) {
        parts.delete(id);
        if (parts.size) return paint();
        dead = true;
        if (stream) stream.getTracks().forEach((t) => t.stop());
        host.remove();
        delete container.__dd;
      },
    });
  }
  function liveLayer(id, part) {
    return (el, o, env) => {
      const S = surface(el.parentNode, env);
      S.set(id, part(o));
      return () => S.drop(id);
    };
  }
  R.blur = liveLayer('blur', (o) => ({ blur: o.amount }));
  R.pixel = liveLayer('pixel', (o) => ({ pixel: o.size, smooth: o.look === 'soft' }));
  const TINT = { yellow: [1, 1, 0], cyan: [0, 1, 1], magenta: [1, 0, 1], green: [0.4, 1, 0.4] };
  R.tint = liveLayer('tint', (o) => ({ tint: TINT[o.color].map((v) => 1 - (1 - v) * (o.amount / 100)) }));

  R.activate = (el, o) => {
    const t = o.lang === 'de'
      ? ['Windows aktivieren', 'Wechseln Sie zu den Einstellungen, um Windows zu aktivieren.']
      : ['Activate Windows', 'Go to Settings to activate Windows.'];
    const box = div(el, 'position:absolute;right:86px;bottom:80px;color:rgba(196,196,196,.58);font-family:"Segoe UI",sans-serif;pointer-events:none;line-height:1.3');
    div(box, 'font-size:24px', t[0]);
    div(box, 'font-size:15px', t[1]);
    return null;
  };

  const BSOD_TEXT = {
    en: { main: "Your PC ran into a problem and needs to restart. We're just collecting some error info, and then we'll restart for you.",
      short: 'Your device ran into a problem and needs to restart.',
      pct: (p) => `${p}% complete`, info: 'For more information about this issue and possible fixes, visit https://www.windows.com/stopcode',
      call: 'If you call a support person, give them this info:', stop: 'Stop code', failed: 'What failed' },
    de: { main: 'Auf Ihrem PC ist ein Problem aufgetreten. Er muss neu gestartet werden. Es werden einige Fehlerinformationen gesammelt, und dann wird ein Neustart für Sie ausgeführt.',
      short: 'Auf Ihrem Gerät ist ein Problem aufgetreten. Es muss neu gestartet werden.',
      pct: (p) => `${p} % abgeschlossen`, info: 'Weitere Informationen zu diesem Problem und möglichen Korrekturen finden Sie unter https://www.windows.com/stopcode',
      call: 'Geben Sie diese Informationen an, wenn Sie sich an einen Supportmitarbeiter wenden:', stop: 'Stoppcode', failed: 'Fehler bei' },
  };
  const FAILED = { SYSTEM_SERVICE_EXCEPTION: 'win32kfull.sys', PAGE_FAULT_IN_NONPAGED_AREA: 'Ntfs.sys', VIDEO_TDR_FAILURE: 'nvlddmkm.sys', KMODE_EXCEPTION_NOT_HANDLED: 'ndis.sys', DPC_WATCHDOG_VIOLATION: 'storport.sys', IRQL_NOT_LESS_OR_EQUAL: 'tcpip.sys' };
  const WINRE = {
    de: { prep: 'Automatische Reparatur wird vorbereitet', diag: 'PC wird diagnostiziert', title: 'Automatische Reparatur', sub: 'Der PC wurde nicht ordnungsgemäß gestartet.',
      body: 'Klicken Sie auf „Neu starten“, um den PC neu zu starten. Dadurch lässt sich das Problem manchmal beheben. Sie können auch auf „Erweiterte Optionen“ klicken, um andere Optionen zum Reparieren des PCs auszuprobieren.',
      log: 'Protokolldatei: C:\\WINDOWS\\System32\\Logfiles\\Srt\\SrtTrail.txt', adv: 'Erweiterte Optionen', restart: 'Neu starten', choose: 'Option auswählen',
      tiles: [['Fortsetzen', 'Beenden und mit Windows 11 fortfahren'], ['Problembehandlung', 'PC zurücksetzen oder erweiterte Optionen anzeigen'], ['PC ausschalten', '']], wait: 'Bitte warten' },
    en: { prep: 'Preparing Automatic Repair', diag: 'Diagnosing your PC', title: 'Automatic Repair', sub: 'Your PC did not start correctly',
      body: 'Press "Restart" to restart your PC, which can sometimes fix the problem. You can also press "Advanced options" to try other options to repair your PC.',
      log: 'Log file: C:\\WINDOWS\\System32\\Logfiles\\Srt\\SrtTrail.txt', adv: 'Advanced options', restart: 'Restart', choose: 'Choose an option',
      tiles: [['Continue', 'Exit and continue to Windows 11'], ['Troubleshoot', 'Reset your PC or see advanced options'], ['Turn off your PC', '']], wait: 'Please wait' },
  };

  function blank(el) { el.innerHTML = ''; return div(el, 'position:absolute;inset:0;background:#000'); }

  // Firmware hands over to Windows: logo first, the dots follow a moment later, optional caption below them.
  function bootScreen(el, f, t, caption, w10) {
    const s = blank(el);
    const logo = div(s, `position:absolute;left:50%;top:40%;width:${(w10 ? 150 : 118) * f}px;height:${(w10 ? 150 : 118) * f}px;transform:translate(-50%,-50%)${w10 ? ' perspective(600px) rotateY(-24deg)' : ''};display:grid;grid-template-columns:1fr 1fr;gap:${5 * f}px`);
    for (let i = 0; i < 4; i++) div(logo, w10 ? 'background:#0a8fe8' : 'background:linear-gradient(160deg,#3cc4ff,#0a72d9)');
    const r = ring(s, 46 * f, `position:absolute;left:50%;top:${caption ? 66 : 76}%;transform:translate(-50%,-50%);opacity:0;transition:opacity .5s`);
    t.after(live(900, 1800), () => { r.style.opacity = '1'; });
    if (caption) div(s, `position:absolute;left:0;right:0;top:74%;text-align:center;color:#fff;font:300 ${21 * f}px "Segoe UI",sans-serif`, caption);
    return s;
  }

  // The last frame hangs, one band jumps sideways like a GPU stall, then the panel goes black.
  function crashIn(el, env, t, then) {
    if (env.preview || !env.shot) return then();
    const bg = `url("${env.shot}") 0 0/${env.W}px ${env.H}px no-repeat`;
    div(el, `position:absolute;inset:0;background:#000 ${bg}`);
    t.after(live(600, 1300), () => {
      for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) {
        const h = live(14, 120), top = live(0, env.H - h), dx = (Math.random() < 0.5 ? -1 : 1) * live(10, 70);
        div(el, `position:absolute;left:0;right:0;top:${top}px;height:${h}px;background:#000 url("${env.shot}") ${dx}px ${-top}px/${env.W}px ${env.H}px no-repeat`);
      }
      t.after(live(250, 700), () => { blank(el); t.after(live(300, 900), then); });
    });
  }

  function qrCanvas(f, env, fg) {
    const q = document.createElement('canvas');
    const m = qrMatrix(), cell = Math.max(1, Math.round(4.3 * f * env.dpr)), pad = cell * 2; // 2-module quiet zone: with 1, scanners miss it at some sizes against the blue
    q.width = q.height = m.length * cell + pad * 2;
    q.style.cssText = `width:${q.width / env.dpr}px;height:${q.height / env.dpr}px;flex:none;image-rendering:pixelated`;
    const qc = q.getContext('2d');
    qc.fillStyle = '#fff'; qc.fillRect(0, 0, q.width, q.height);
    qc.fillStyle = fg;
    m.forEach((rowm, y) => rowm.forEach((v, x) => v && qc.fillRect(pad + x * cell, pad + y * cell, cell, cell)));
    return q;
  }

  R.bsod = (el, o, env) => {
    const f = env.H / 1080;
    const T = BSOD_TEXT[o.lang], W = WINRE[o.lang];
    const font = 'font-family:"Segoe UI Light","Segoe UI",sans-serif;font-weight:300;color:#fff';
    el.style.cursor = 'none';
    const t = timers();
    let crashes = 0;

    const crash = () => {
      el.innerHTML = '';
      el.style.cursor = 'none';
      crashes++;
      let pct;
      if (o.style === 'new') { // 2025 design: black, no face, no QR code
        const bg = div(el, `position:absolute;inset:0;background:#000;${font}`);
        const col = div(bg, `position:absolute;left:${env.W * 0.1}px;top:${env.H * 0.36}px;width:${Math.min(env.W * 0.8, 1100 * f)}px`);
        div(col, `font-size:${30 * f}px;line-height:1.35`, T.short);
        pct = div(col, `font-size:${30 * f}px;margin-top:${26 * f}px`, T.pct(0));
        const foot = div(bg, `position:absolute;left:${env.W * 0.1}px;bottom:${env.H * 0.12}px;font-size:${15 * f}px;line-height:1.5;font-weight:400`);
        div(foot, '', `${T.stop}: ${o.code}`);
        if (FAILED[o.code]) div(foot, '', `${T.failed}: ${FAILED[o.code]}`);
      } else {
        const blue = '#0078d7';
        const bg = div(el, `position:absolute;inset:0;background:${blue};${font}`);
        const col = div(bg, `position:absolute;left:${env.W * 0.1}px;top:${env.H * 0.205}px;width:${Math.min(env.W * 0.8, 830 * f)}px`);
        div(col, `font-size:${152 * f}px;line-height:1;margin-bottom:${34 * f}px;margin-left:${-6 * f}px`, ':(');
        div(col, `font-size:${28.5 * f}px;line-height:1.34`, T.main);
        pct = div(col, `font-size:${28.5 * f}px;margin-top:${36 * f}px`, T.pct(0));
        const row = div(col, `display:flex;align-items:flex-start;gap:${18 * f}px;margin-top:${46 * f}px`);
        row.appendChild(qrCanvas(f, env, blue));
        const info = div(row, `font-size:${15.5 * f}px;line-height:1.4;padding-top:${2 * f}px`);
        div(info, '', T.info);
        div(info, `margin-top:${18 * f}px`, T.call);
        div(info, '', `${T.stop}: ${o.code}`);
        if (FAILED[o.code]) div(info, '', `${T.failed}: ${FAILED[o.code]}`);
      }
      // the dump is written in uneven bursts: a long 0 %, then jumps
      let p = 0;
      const tick = () => {
        p = Math.min(100, p + Math.round(live(3, 22)));
        pct.textContent = T.pct(p);
        if (p < 100) return t.after(live(900, 4200), tick);
        if (o.after !== 'stay') t.after(live(1200, 2600), reboot);
      };
      t.after(live(3500, 8000), tick);
    };

    // after the dump: screen off, firmware, Windows tries again and crashes again
    const reboot = () => {
      blank(el);
      t.after(live(1800, 3200), () => {
        if (o.after === 'repair' && crashes >= 2) return repairPrep();
        bootScreen(el, f, t);
        t.after(live(4500, 9000), crash);
      });
    };

    // third failed start: Windows gives up and opens the recovery environment
    const repairPrep = () => {
      bootScreen(el, f, t, W.prep);
      t.after(live(7000, 12000), () => {
        blank(el);
        t.after(live(1500, 2500), () => {
          bootScreen(el, f, t, W.diag);
          t.after(live(9000, 16000), repair);
        });
      });
    };

    const reBlue = '#0b5cad';
    const button = (parent, label, filled, onClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = `font:400 ${15 * f}px "Segoe UI",sans-serif;color:${filled ? '#0b5cad' : '#fff'};background:${filled ? '#fff' : 'transparent'};border:${2 * f}px solid #fff;padding:${7 * f}px ${22 * f}px;min-width:${150 * f}px;cursor:default`;
      b.addEventListener('mousedown', () => { b.style.opacity = '.75'; });
      b.addEventListener('mouseup', () => { b.style.opacity = '1'; });
      b.addEventListener('click', onClick);
      parent.appendChild(b);
      return b;
    };
    const restartFromRe = () => {
      el.style.cursor = 'none';
      const s = div(blank(el), `position:absolute;inset:0;background:${reBlue};${font}`);
      ring(s, 40 * f, 'position:absolute;left:50%;top:46%;transform:translate(-50%,-50%)');
      div(s, `position:absolute;left:0;right:0;top:53%;text-align:center;font-size:${22 * f}px`, W.wait);
      t.after(live(2500, 5000), () => { crashes = 0; reboot(); });
    };

    const repair = () => {
      el.innerHTML = '';
      el.style.cursor = 'default';
      const s = div(el, `position:absolute;inset:0;background:${reBlue};${font}`);
      const col = div(s, `position:absolute;left:${env.W * 0.13}px;top:${env.H * 0.16}px;width:${Math.min(env.W * 0.74, 1100 * f)}px`);
      div(col, `font-size:${42 * f}px;margin-bottom:${30 * f}px`, W.title);
      div(col, `font-size:${26 * f}px;margin-bottom:${22 * f}px`, W.sub);
      div(col, `font-size:${15.5 * f}px;line-height:1.5;max-width:${760 * f}px`, W.body);
      div(col, `font-size:${15.5 * f}px;margin-top:${24 * f}px`, W.log);
      const bar = div(s, `position:absolute;right:${env.W * 0.13}px;bottom:${env.H * 0.14}px;display:flex;gap:${14 * f}px`);
      button(bar, W.adv, false, choose);
      button(bar, W.restart, true, restartFromRe);
    };

    const ICONS = [
      '<path d="M8 24h28M26 14l10 10-10 10" stroke="#fff" stroke-width="2.4" fill="none"/>',
      '<path d="M14 34l12-12M24 12a8 8 0 0 0 10 10l-4 4-10-10z" stroke="#fff" stroke-width="2.4" fill="none"/><path d="M10 38l6-6" stroke="#fff" stroke-width="4"/>',
      '<path d="M24 8v14M15 14a13 13 0 1 0 18 0" stroke="#fff" stroke-width="2.4" fill="none"/>',
    ];
    const choose = () => {
      el.innerHTML = '';
      el.style.cursor = 'default';
      const s = div(el, `position:absolute;inset:0;background:${reBlue};${font}`);
      div(s, `position:absolute;left:${env.W * 0.13}px;top:${env.H * 0.12}px;font-size:${42 * f}px`, W.choose);
      const list = div(s, `position:absolute;left:${env.W * 0.13}px;top:${env.H * 0.26}px;display:flex;flex-direction:column;gap:${10 * f}px`);
      W.tiles.forEach(([name, sub], i) => {
        const tile = div(list, `display:flex;align-items:center;gap:${16 * f}px;padding:${10 * f}px ${16 * f}px;width:${420 * f}px;cursor:default`);
        tile.innerHTML = `<svg viewBox="0 0 48 48" width="${48 * f}" height="${48 * f}" style="flex:none">${ICONS[i]}</svg>`;
        const txt = div(tile, '');
        div(txt, `font-size:${22 * f}px`, name);
        if (sub) div(txt, `font-size:${13.5 * f}px;opacity:.9`, sub);
        tile.addEventListener('mouseenter', () => { tile.style.background = 'rgba(255,255,255,.12)'; });
        tile.addEventListener('mouseleave', () => { tile.style.background = ''; });
        tile.addEventListener('click', restartFromRe);
      });
    };

    crashIn(el, env, t, crash);
    return t.clear;
  };

  R.update = (el, o, env) => {
    const f = env.H / 1080;
    el.style.cursor = 'none';
    const w11 = o.style === 'win11', de = o.lang === 'de';
    const t = timers();
    const S = {
      work: (p) => w11 ? (de ? `Arbeiten an Updates  ${p} %` : `Working on updates  ${p}%`) : (de ? `Arbeiten an Updates  ${p} % abgeschlossen.` : `Working on updates  ${p}% complete.`),
      keep: w11 ? (de ? 'Lassen Sie den Computer eingeschaltet.' : 'Please keep your computer on.') : (de ? 'Schalten Sie den Computer nicht aus.' : "Don't turn off your computer."),
      foot: w11 ? (de ? 'Der Computer wird möglicherweise mehrmals neu gestartet.' : 'Your computer may restart a few times.') : (de ? 'Ihr Computer wird mehrmals neu gestartet.' : 'Your PC will restart several times. Sit back and relax.'),
      restarting: de ? 'Wird neu gestartet' : 'Restarting',
      fail: de ? 'Die Updates konnten nicht abgeschlossen werden.' : "We couldn't complete the updates",
      undo: de ? 'Änderungen werden rückgängig gemacht.' : 'Undoing changes',
      off: de ? 'Schalten Sie den Computer nicht aus.' : "Don't turn off your computer",
    };
    let l1, l2;
    const page = (a, b, foot) => {
      el.innerHTML = '';
      const bg = div(el, `position:absolute;inset:0;background:${w11 ? '#000' : '#0063b1'};color:#fff;font-family:"Segoe UI Light","Segoe UI",sans-serif;font-weight:300;text-align:center`);
      ring(bg, 58 * f, `position:absolute;left:50%;top:${w11 ? 44 : 40}%;transform:translate(-50%,-50%)`);
      const text = div(bg, `position:absolute;left:0;right:0;top:${w11 ? 52 : 47}%;font-size:${(w11 ? 22 : 25) * f}px;line-height:1.55;white-space:pre`);
      l1 = div(text, '', a);
      l2 = div(text, '', b || '');
      if (foot) div(bg, `position:absolute;left:0;right:0;bottom:${w11 ? 9 : 8}%;font-size:${(w11 ? 17 : 21) * f}px`, S.foot);
    };

    // restart between update phases: text changes, screen off, firmware logo, back to the updates
    const restart = (then) => {
      page(S.restarting, '', false);
      t.after(live(3000, 6000), () => {
        blank(el);
        t.after(live(1800, 3500), () => {
          bootScreen(el, f, t, '', !w11);
          t.after(live(5000, 10000), then);
        });
      });
    };

    let p = o.start;
    const ends = o.flow === 'stuck' ? [99] : [30, 75, 100];
    const work = () => { page(S.work(p), S.keep, true); t.after(live(1500, 4000), step); };
    const step = () => {
      const end = ends.find((e) => e > p) ?? 100;
      // real installers crawl: mostly 1 % at a time, sometimes a jump, sometimes a long stall
      const stall = Math.random() < 0.08 ? live(25000, 70000) : 0;
      p = Math.min(end, p + (Math.random() < 0.15 ? 2 + Math.floor(Math.random() * 4) : 1));
      l1.textContent = S.work(p);
      if (p < end) return t.after(stall || live(2500, 11000), step);
      if (o.flow === 'stuck') return; // 99 % forever
      if (end < 100) return t.after(live(4000, 9000), () => restart(work));
      if (o.flow === 'undo') return t.after(live(6000, 12000), undo);
      t.after(live(4000, 9000), () => restart(() => { p = 0; work(); }));
    };
    const undo = () => {
      page(S.fail, S.undo, false);
      l2.insertAdjacentHTML('afterend', `<div>${S.off}</div>`);
      t.after(live(30000, 60000), () => restart(() => {
        page(S.fail, S.undo, false);
        t.after(live(20000, 40000), () => restart(() => { p = 0; work(); }));
      }));
    };
    page(S.work(p), S.keep, true);
    t.after(o.flow === 'stuck' ? 2000 : live(6000, 20000), step);
    return t.clear;
  };

  R.freeze = (el, o, env) => {
    el.style.cursor = { busy: 'wait', hidden: 'none' }[o.pointer] || 'default';
    if (env.shot) div(el, `position:absolute;inset:0;background:#000 url("${env.shot}") center/100% 100% no-repeat`);
    else div(el, 'position:absolute;inset:0;background:#000');
    return null;
  };

  // A screen effect on a second monitor: Windows shows black there.
  function mountSecondary(container, id, env) {
    const el = div(container, 'position:absolute;inset:0;background:#000');
    if (id === 'freeze' && env.shot) el.style.background = `#000 url("${env.shot}") center/100% 100% no-repeat`;
    el.style.cursor = 'none';
    return { el, stop() {} };
  }

  function mountLayer(container, id, opts, env) {
    const def = DEFS.find((d) => d.id === id);
    const el = div(container, `position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:${def.kind === 'screen' ? 1 : 3 + DEFS.indexOf(def)}`);
    if (def.kind === 'screen') el.style.pointerEvents = 'auto';
    const o = Object.assign(defaults(id), opts);
    let stop = null;
    try { stop = R[id](el, o, env); } catch (e) { console.error('[Dropdown] effect failed', id, e); }
    return { el, stop: () => { if (stop) stop(); } };
  }

  const api = { DEFS, defaults, mountLayer, mountSecondary, rng, qrMatrix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.DropdownEffects = api;
})(typeof window !== 'undefined' ? window : globalThis);
