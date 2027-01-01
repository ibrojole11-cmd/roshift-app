// How animations from Blender become ModuleScripts, and the two small scripts in the folder rigs that play them: bones don't move without them.
const fs = require('fs'), path = require('path');
const read = file => fs.readFileSync(path.join(__dirname, 'rigs', file), 'utf8'), text = s => JSON.stringify(String(s)).replace(/\\u([0-9a-f]{4})/gi, '\\u{$1}');
const num = n => { if (!Number.isFinite(+n)) throw Error('That is not a number.'); return String(+(+n).toFixed(4)).replace(/^(-?)0\./, '$1.'); };
const safe = name => String(name).replace(/\./g, ' ').trim(); // a dot would be a new folder
const RIGS = 'ReplicatedStorage.Rigs', item = (folder, name, cls, source, props) => ({ folder, name, class: cls, ...(source && { source }), ...(props && { props }) });

const clip = c => `-- Made in Blender with Roshift. Play it with ReplicatedStorage.Rigs.RigPlayer
-- Each track: seconds, then turned x y z in degrees, then moved x y z in studs
return {
	name = ${text(c.name)}, seconds = ${num(c.seconds)}, looped = ${!!c.looped}, priority = ${text(c.priority)},${c.speed ? ` speed = ${num(c.speed)},` : ''}
	markers = { ${(c.markers || []).map(m => `{ name = ${text(m.name)}, time = ${num(m.time)} }`).join(', ')} },
	tracks = {
${Object.entries(c.tracks).map(([bone, keys]) => `		[${text(bone)}] = { ${keys.map(k => k.map(num).join(',')).join(', ')} },`).join('\n')}
	},
}
`;
const clips = (model, list) => list.map(c => item(`${RIGS}.Clips.${safe(model)}`, safe(c.name), 'ModuleScript', clip(c)));
const player = () => item(RIGS, 'RigPlayer', 'ModuleScript', read('RigPlayer.luau'));
const mover = () => item('StarterPlayer.StarterPlayerScripts', 'RigClient', 'LocalScript', read('RigClient.client.luau'));

module.exports = { clips, player, mover, safe };
