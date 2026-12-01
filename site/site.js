(() => {
  'use strict';
  const E = window.DropdownEffects;
  const REPO = 'drhochunendlich/Dropdown';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The catalogue: real effects from the app; the line under each name is ours.
  // page = drawn by effects.js over the page, css = done with page styles, full = full-screen scene.
  const ROWS = [
    ['line', 'page', 'Ein einziger Strich. Reicht für drei Telefonate mit dem Support.'],
    ['bands', 'page', 'Sieht nach Garantiefall aus. Fühlt sich auch so an.'],
    ['deadpx', 'page', 'Wer ihn einmal gesehen hat, sieht nichts anderes mehr.'],
    ['crack', 'page', 'Niemand hat ihn fallen lassen. Trotzdem schauen sich jetzt alle gegenseitig an.'],
    ['pressure', 'page', 'Für Kollegen, die beim Erklären immer mit dem Finger auf den Bildschirm drücken.'],
    ['bleed', 'page', 'Fällt erst im Dunkeln auf. Also beim Filmabend.'],
    ['flicker', 'page', 'Hört sofort auf, wenn jemand hinschaut. Fängt wieder an, wenn er geht.'],
    ['dust', 'page', 'Wird weggewischt. Ist noch da. Wird fester weggewischt.'],
    ['blur', 'css', 'Erst putzt man die Brille. Dann den Bildschirm. Dann noch mal die Brille.'],
    ['tint', 'css', 'Klingt nach lockerem Kabel. Ist keins. Wird trotzdem fünfmal neu angesteckt.'],
    ['activate', 'page', 'Kennt jeder, hat jeder schon mal ignoriert. Diesmal mit Absicht.'],
    ['freeze', 'freeze', 'Die Seite reagiert nicht mehr. Klicken hilft nicht. Fester klicken auch nicht. Esc hilft.'],
    ['bsod', 'full', 'Startet sich selbst neu. Mehrmals. Beenden mit Esc.'],
    ['update', 'full', 'Bitte schalten Sie den Computer nicht aus. Es würde eh nichts bringen. Beenden mit Esc.'],
  ];

  const fx = document.getElementById('fx');
  const list = document.getElementById('defects');
  const tray = document.getElementById('tray');
  const trayTxt = document.getElementById('tray-txt');
  const full = document.getElementById('full');
  const page = [document.querySelector('main'), document.querySelector('.bar'), document.querySelector('.foot')];
  const on = new Map(); // id -> stop()
  let touched = false; // the hero line alone does not need the tray; it would cover the hero on phones
  const env = () => ({ W: innerWidth, H: innerHeight, dpr: devicePixelRatio || 1, preview: false, shot: null });

  // ---------- catalogue ----------
  for (const [id, how, joke] of ROWS) {
    const def = E.DEFS.find((d) => d.id === id);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'defect';
    b.dataset.id = id;
    if (how === 'full') b.dataset.full = id;
    else b.setAttribute('role', 'switch'), b.setAttribute('aria-checked', 'false');
    b.innerHTML = `<span class="d-name"></span><span class="d-joke"></span><span class="${how === 'full' ? 'd-go' : 'd-sw'}" aria-hidden="true">${how === 'full' ? 'Zeigen' : '<i></i>'}</span>`;
    b.querySelector('.d-name').textContent = def.name;
    b.querySelector('.d-joke').textContent = joke;
    if (how !== 'full') b.addEventListener('click', () => { touched = true; toggle(id, how); });
    li.style.setProperty('--i', list.children.length);
    li.appendChild(b);
    list.appendChild(li);
  }
  document.querySelectorAll('#keys kbd').forEach((k, i) => k.style.setProperty('--i', i));

  const PAGE_OPTS = { line: { color: 'green' } }; // white would vanish on a white page
  function mountPage(id) {
    const m = E.mountLayer(fx, id, PAGE_OPTS[id] || {}, env());
    return () => { m.stop(); m.el.remove(); };
  }

  function mountCss(id) {
    if (id === 'blur') {
      page.forEach((el) => { el.style.filter = 'blur(1.1px)'; });
      return () => page.forEach((el) => { el.style.filter = ''; });
    }
    const veil = document.createElement('div'); // a missing blue channel: multiply with yellow
    veil.className = 'tint';
    fx.appendChild(veil);
    return () => veil.remove();
  }

  function mountFreeze() {
    const m = E.mountLayer(document.body, 'freeze', {}, env());
    m.el.style.cssText += ';position:fixed;z-index:60';
    const block = (e) => { if (!e.ctrlKey) e.preventDefault(); };
    document.documentElement.classList.add('frozen');
    addEventListener('wheel', block, { passive: false });
    addEventListener('touchmove', block, { passive: false });
    return () => {
      m.stop(); m.el.remove();
      document.documentElement.classList.remove('frozen');
      removeEventListener('wheel', block);
      removeEventListener('touchmove', block);
    };
  }

  function toggle(id, how, force) {
    const want = force ?? !on.has(id);
    if (want === on.has(id)) return;
    if (want) on.set(id, how === 'css' ? mountCss(id) : how === 'freeze' ? mountFreeze() : mountPage(id));
    else { on.get(id)(); on.delete(id); }
    const b = list.querySelector(`[data-id="${id}"]`);
    b.setAttribute('aria-checked', String(want));
    render();
  }

  function render() {
    const n = on.size;
    if (!n || !touched) { tray.classList.remove('in'); setTimeout(() => { if (!on.size || !touched) tray.hidden = true; }, 220); return; }
    trayTxt.textContent = n === 1 ? '1 Fehlerbild läuft' : `${n} Fehlerbilder laufen`;
    tray.hidden = false;
    requestAnimationFrame(() => tray.classList.add('in'));
  }

  function stopAll() {
    [...on.keys()].forEach((id) => toggle(id, null, false));
    closeFull();
  }
  document.getElementById('tray-off').addEventListener('click', stopAll);

  // Page-wide effects are drawn for one viewport size: redraw after a resize.
  let rs;
  addEventListener('resize', () => {
    clearTimeout(rs);
    rs = setTimeout(() => {
      for (const [id, stop] of on) {
        const how = ROWS.find((r) => r[0] === id)[1];
        if (how !== 'page') continue;
        stop(); on.set(id, mountPage(id));
      }
    }, 200);
  });

  // ---------- full-screen scenes ----------
  let scene = null;
  async function openFull(id) {
    closeFull();
    full.hidden = false;
    try { await full.requestFullscreen({ navigationUI: 'hide' }); } catch { /* iPhone and co.: the fixed layer still covers the page */ }
    await new Promise((r) => requestAnimationFrame(r));
    const m = E.mountLayer(full, id, {}, { W: full.clientWidth, H: full.clientHeight, dpr: devicePixelRatio || 1, preview: false, shot: null });
    scene = m;
  }
  function closeFull() {
    if (scene) { scene.stop(); scene.el.remove(); scene = null; }
    full.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && scene) closeFull(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-full]');
    if (b) openFull(b.dataset.full);
  });

  // ---------- keys ----------
  const keys = document.getElementById('keys');
  const hint = document.getElementById('keys-hint');
  const keyEl = (e) => keys.querySelector(`[data-k="${e.key.length === 1 ? e.key.toLowerCase() : e.key}"]`);
  addEventListener('keydown', (e) => {
    keyEl(e)?.classList.add('down');
    if (e.ctrlKey && e.altKey && e.shiftKey && e.code === 'KeyE') {
      e.preventDefault();
      const had = on.size || scene;
      stopAll();
      hint.textContent = had ? 'Alles beendet. Siehst du, so einfach.' : 'Richtig gedrückt. Es lief nur gerade nichts.';
      keys.classList.remove('hit'); void keys.offsetWidth; keys.classList.add('hit');
      return;
    }
    if (e.key === 'Escape') {
      if (scene) closeFull();
      else if (on.has('freeze')) toggle('freeze', 'freeze', false);
    }
  });
  addEventListener('keyup', (e) => {
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt') keys.querySelectorAll('.down').forEach((k) => k.classList.remove('down'));
    else keyEl(e)?.classList.remove('down');
  });
  addEventListener('blur', () => keys.querySelectorAll('.down').forEach((k) => k.classList.remove('down')));

  // ---------- live scenes in the monitors ----------
  const SCENE_W = 1920, SCENE_H = 1080;
  for (const box of document.querySelectorAll('[data-live]')) {
    const stage = document.createElement('div');
    stage.className = 'stage';
    stage.style.cssText = `width:${SCENE_W}px;height:${SCENE_H}px`;
    box.appendChild(stage);
    new ResizeObserver(() => { stage.style.transform = `scale(${box.clientWidth / SCENE_W})`; }).observe(box);
    let m = null;
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !m) m = E.mountLayer(stage, box.dataset.live, {}, { W: SCENE_W, H: SCENE_H, dpr: 1, preview: false, shot: null });
      else if (!en.isIntersecting && m) { m.stop(); m.el.remove(); m = null; }
    }, { threshold: 0.15 }).observe(box);
  }

  // ---------- chapter colours ----------
  const tones = new IntersectionObserver((ens) => {
    for (const en of ens) if (en.isIntersecting) document.body.dataset.tone = en.target.dataset.tone;
  }, { rootMargin: '-45% 0px -54% 0px' });
  document.querySelectorAll('[data-tone]').forEach((s) => tones.observe(s));

  const reveal = new IntersectionObserver((ens) => {
    for (const en of ens) if (en.isIntersecting) { en.target.classList.add('seen'); reveal.unobserve(en.target); }
  }, { threshold: 0.2 });
  document.querySelectorAll('.ch:not(.hero)').forEach((s) => { s.classList.add('later'); reveal.observe(s); });

  // ---------- film: the rendered laptop, one frame per scroll position ----------
  (() => {
    const film = document.getElementById('film');
    const canvas = film.querySelector('.film-canvas');
    const view = film.querySelector('.film-view');
    const beats = [...film.querySelectorAll('.beat')];
    const ctx = canvas.getContext('2d');
    const N = 140;
    const dir = `media/${innerWidth < 700 ? 640 : 1200}/`;
    const imgs = new Array(N);
    // story beats in frames: the hit, the Bluescreen, the four keys, the shards flying home
    const toneAt = (f) => (f < 44 ? 'paper' : f < 76 ? 'blue' : f < 106 ? 'red' : 'paper');
    let cur = 0, target = 0, raf = 0, visible = true, inFilm = true;

    const load = (i) => new Promise((res) => {
      if (imgs[i]) return res();
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { imgs[i] = im; res(); };
      im.onerror = res;
      im.src = `${dir}f${String(i).padStart(4, '0')}.webp`;
    });
    const nearest = (i) => {
      for (let d = 0; d < N; d++) { if (imgs[i - d]) return imgs[i - d]; if (imgs[i + d]) return imgs[i + d]; }
      return null;
    };

    function size() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      draw();
    }
    function draw() {
      const i = Math.floor(cur), f = cur - i;
      const a = imgs[i] || nearest(i);
      if (!a) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
      ctx.drawImage(a, 0, 0, canvas.width, canvas.height);
      const b = imgs[i + 1];
      if (f > 0.01 && b) { ctx.globalAlpha = f; ctx.drawImage(b, 0, 0, canvas.width, canvas.height); }
    }
    function tick() {
      raf = 0;
      cur += (target - cur) * (reduced ? 1 : 0.16);
      if (Math.abs(target - cur) < 0.01) cur = target;
      draw();
      if (cur !== target && visible) raf = requestAnimationFrame(tick);
    }
    function onScroll() {
      const r = film.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      target = Math.round(p * (N - 1));
      beats.forEach((b) => {
        const on = p >= +b.dataset.from && p < +b.dataset.to;
        b.classList.toggle('on', on);
        b.classList.toggle('past', !on && p >= +b.dataset.to);
      });
      inFilm = r.top <= innerHeight * 0.5 && r.bottom >= innerHeight * 0.5;
      if (inFilm) document.body.dataset.tone = toneAt(target);
      view.style.setProperty('--shadow', target > 42 && target < 108 ? 0 : 1);
      if (!raf && visible) raf = requestAnimationFrame(tick);
    }

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) onScroll(); }).observe(film);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', size);

    // a small tilt towards the pointer: the laptop has weight, the page does not
    if (!reduced && matchMedia('(hover: hover)').matches) {
      let tx = 0, ty = 0, rx = 0, ry = 0, tr = 0;
      const spin = () => {
        rx += (tx - rx) * 0.08; ry += (ty - ry) * 0.08;
        canvas.style.transform = `perspective(1400px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        tr = Math.abs(tx - rx) + Math.abs(ty - ry) > 0.01 ? requestAnimationFrame(spin) : 0;
      };
      film.addEventListener('pointermove', (e) => {
        tx = (e.clientY / innerHeight - 0.5) * -5; ty = (e.clientX / innerWidth - 0.5) * 7;
        if (!tr) tr = requestAnimationFrame(spin);
      });
    }

    load(0).then(() => {
      size(); onScroll();
      film.classList.add('ready');
      const key = [43, 60, 90, 116, 139];
      return Promise.all(key.map(load));
    }).then(async () => {
      // the rest in order, a few at a time, so scrolling early still finds its neighbours
      const rest = [...Array(N).keys()].filter((i) => !imgs[i]);
      for (let k = 0; k < rest.length; k += 6) { await Promise.all(rest.slice(k, k + 6).map(load)); draw(); }
    });
  })();

  // ---------- download: straight to the newest installer ----------
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      const exe = rel?.assets?.find((a) => a.name.endsWith('.exe'));
      if (exe) document.querySelectorAll('[data-download]').forEach((a) => { a.href = exe.browser_download_url; });
    })
    .catch(() => {});

  // The hero line is the first defect: it appears once the headline is in.
  setTimeout(() => toggle('line', 'page', true), reduced ? 0 : 1300);
})();
