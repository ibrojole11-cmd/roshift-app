// Makes content/version.json, and the two files an installed app looks at: update.json and the content itself. Usage: node build/pack.js 1.0.12
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { pack } = require('../shell/updater.js');
const root = path.join(__dirname, '..'), version = process.argv[2] || JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version, shell = 2, app = 3; // shell: the oldest shell this content works with. app: the shell in this folder, the same as SHELL in shell/main.js. build/apps.js adds the apps themselves
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Give a version like 1.0.12');
fs.writeFileSync(path.join(root, 'content', 'version.json'), JSON.stringify({ version }) + '\n'); const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))); p.version = version; fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(p, null, 2) + '\n');
const data = pack(path.join(root, 'content')), file = `roshift-content-${version}.gz`, out = path.join(root, 'out'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, file), data); fs.writeFileSync(path.join(out, 'update.json'), JSON.stringify({ version, shell, app, file, sha256: crypto.createHash('sha256').update(data).digest('hex') }, null, 2) + '\n'); console.log(`${file} ${(data.length / 1024).toFixed(0)} KB`);
