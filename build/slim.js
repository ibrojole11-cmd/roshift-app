// Runs after the app is put together, before it is signed. Takes out what Roshift never uses, and stops the build when the app gets too big
const fs = require('fs'), path = require('path'), MOST = 300e6;
exports.default = async ({ appOutDir, electronPlatformName: on, arch }) => {
  if (on === 'win32') for (const f of ['dxcompiler.dll', 'dxil.dll']) fs.rmSync(path.join(appOutDir, f), { force: true }); // only for WebGPU, which Roshift doesn't use. Other languages of Chromium's own menus are left out by electronLanguages in package.json
  let size = 0; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.isFile()) size += fs.statSync(f).size; } })(appOutDir);
  console.log(`  • size  ${on} ${{ 1: 'x64', 3: 'arm64' }[arch] || arch} ${(size / 1e6).toFixed(0)} MB`); if (size > MOST) throw Error(`The app is bigger than ${MOST / 1e6} MB`);
};
