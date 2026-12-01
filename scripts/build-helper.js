// Compiles the key blocking helper with the C# compiler that ships with Windows (.NET Framework 4).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const csc = path.join(process.env.WINDIR || 'C:\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
fs.mkdirSync(path.join(root, 'bin'), { recursive: true });
execFileSync(csc, ['-nologo', '-target:winexe', '-optimize', `-out:${path.join(root, 'bin', 'keyblock.exe')}`, path.join(root, 'native', 'keyblock.cs')], { stdio: 'inherit' });
