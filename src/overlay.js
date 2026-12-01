(async () => {
  const data = await window.dropdown.overlayInit();
  if (!data) return;
  const root = document.getElementById('root');
  const env = { W: screen.width, H: screen.height, dpr: devicePixelRatio, preview: false, shot: data.shot, sourceId: data.sourceId };
  const E = window.DropdownEffects;
  if (data.screen) {
    if (data.primary) E.mountLayer(root, data.screen.id, data.screen.opts, env);
    else E.mountSecondary(root, data.screen.id, env);
  }
  for (const l of data.layers) {
    if (data.screen && E.DEFS.find((d) => d.id === l.id)?.live) continue; // a full-screen scene hides the desktop anyway
    E.mountLayer(root, l.id, l.opts, env);
  }
})();
