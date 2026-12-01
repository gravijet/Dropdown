(async () => {
  const data = await window.dropdown.overlayInit();
  if (!data) return;
  const root = document.getElementById('root');
  const env = { W: innerWidth, H: innerHeight, dpr: devicePixelRatio, preview: false, shot: data.shot };
  const E = window.DropdownEffects;
  if (data.screen) {
    if (data.primary) E.mountLayer(root, data.screen.id, data.screen.opts, env);
    else E.mountSecondary(root, data.screen.id, env);
  }
  for (const l of data.layers) E.mountLayer(root, l.id, l.opts, env);
})();
