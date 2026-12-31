// Adds the finished apps to update.json, so an installed app can swap itself for the whole new one. Usage: node build/apps.js folder
const fs = require('fs'), path = require('path'), crypto = require('crypto'), dir = process.argv[2], to = path.join(dir, 'update.json'), m = JSON.parse(fs.readFileSync(to));
m.apps = Object.fromEntries(Object.entries({ 'mac-arm64': 'Roshift-Mac.dmg', 'mac-x64': 'Roshift-Mac-Intel.dmg', win: 'Roshift-Windows.exe' }).map(([kind, file]) => { const d = fs.readFileSync(path.join(dir, file)); return [kind, { file, size: d.length, sha256: crypto.createHash('sha256').update(d).digest('hex') }]; }));
fs.writeFileSync(to, JSON.stringify(m, null, 2) + '\n'); console.log(m);
