// Puts the Roshift plugin in Roblox Studio's plugins folder, and keeps it up to date.
const fs = require('fs'), os = require('os'), path = require('path');
const FROM = path.join(__dirname, 'Roshift.rbxm');
const ROBLOX = process.env.ROBLOX_DIR || (process.platform === 'darwin' ? path.join(os.homedir(), 'Documents', 'Roblox') : process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Roblox') : '');
const TO = ROBLOX && path.join(ROBLOX, 'Plugins', 'Roshift.rbxm');
const put = () => { fs.mkdirSync(path.dirname(TO), { recursive: true }); fs.copyFileSync(FROM, TO); };
exports.add = () => { // false: this computer has no known Roblox folder, or it can't be written to
  if (!ROBLOX) return { added: false };
  try { put(); return { added: true }; } catch { return { added: false }; }
};
exports.remove = () => { if (TO) fs.rmSync(TO, { force: true }); }; // when Roshift is deleted
exports.refresh = () => { try { if (TO && fs.existsSync(TO) && !fs.readFileSync(TO).equals(fs.readFileSync(FROM))) { put(); return true; } } catch {} return false; }; // only if it was added before
