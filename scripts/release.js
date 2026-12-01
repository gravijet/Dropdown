// Builds the installer and publishes it as a GitHub release for the version in package.json.
// gh uploads the files; electron-builder's own uploader dropped the large installer silently.
const { execSync } = require('child_process');
const v = `v${require('../package.json').version}`;
const run = (c) => execSync(c, { stdio: 'inherit' });
run('npx electron-builder --win nsis --publish never');
const files = [`dist/Dropdown-Setup-${v.slice(1)}.exe`, `dist/Dropdown-Setup-${v.slice(1)}.exe.blockmap`, 'dist/latest.yml'].join(' ');
let exists = true;
try { execSync(`gh release view ${v}`, { stdio: 'ignore' }); } catch { exists = false; }
if (exists) run(`gh release upload ${v} ${files} --clobber`);
else run(`gh release create ${v} ${files} --title ${v.slice(1)} --generate-notes --latest`);
