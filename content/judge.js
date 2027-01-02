// “Approve for me”: which steps are safe to just do, and which ones you should see first. Gives back the reason in plain words, or nothing when it's fine.
// It looks at what a step really does: taking away something the AI made itself is fine, taking away something of yours is not.
const UP = new Set(['upload_image', 'import_assets', 'generate_mesh', 'generate_material', 'blender_to_studio', 'texture_to_studio', 'rig_to_studio', 'sound_to_studio', 'figma_to_studio', 'animation_to_studio', 'generate_animation', 'make_ability', 'vfx_gen']);
const PLAIN = new Set('part model folder meshpart script localscript modulescript frame textlabel textbutton imagelabel screengui handle main config settings base union attachment weld sound'.split(' ')); // names that half of all games have, so a name alone proves nothing
const last = p => String(p || '').replace(/\["([^"]*)"\]/g, '.$1').split('.').filter(Boolean).pop() || '', whole = p => String(p || '').replace(/\["([^"]*)"\]/g, '.$1').replace(/^game\./, '').replace(/^Workspace\b/, 'workspace').replace(/\[\d+\]$/, '').toLowerCase();
const bare = code => String(code || '').replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, ' ').replace(/--[^\n]*/g, ' '); // without comments

function anywhere(code) { // never fine without asking, in a script or run at once
  if (/\b(loadstring|getfenv|setfenv)\b/.test(code)) return 'It runs code that can’t be read beforehand.';
  if (/\brequire\s*\(\s*(\d|tonumber)/.test(code)) return 'It runs somebody else’s code from the Creator Store.';
  if (/\[\s*(["'])[^"'\n]*\1\s*(\.\.[^\]\n]*)?\]\s*\(/.test(code)) return 'It calls something in a hidden way.';
  if (/HttpService\b[\s\S]*(GetAsync|PostAsync|RequestAsync)|:\s*(GetAsync|PostAsync|RequestAsync)\s*\(\s*["']https?:/.test(code)) return 'It sends or loads something over the internet.';
  return '';
}
function before(code, end) { // the thing in front of :Destroy(), with everything that belongs to it
  let i = end, deep = 0; while (i > 0) { const c = code[i - 1]; if (c === ')' || c === ']') deep++; else if (c === '(' || c === '[') { if (!deep) break; deep--; } else if (!deep && !/[\w.:]/.test(c)) break; i--; } return code.slice(i, end).trim();
}
function gone(code, made) { // what this code takes away that the AI didn't make. Gives back a name, or nothing
  const own = new Set(), named = new Map(), mine = n => made.has('name ' + n.toLowerCase()) && !PLAIN.has(n.toLowerCase());
  for (const m of code.matchAll(/(?:local\s+)?([A-Za-z_]\w*)\s*(?::\s*[\w.]+\s*)?=\s*([^\n]+)/g)) { // what each word in the code stands for
    const [, word, value] = m; if (/^Instance\.(new|fromExisting)\b|:\s*Clone\s*\(\s*\)\s*;?\s*$/.test(value)) { own.add(word); named.delete(word); continue; }
    const find = /(?:FindFirstChild|WaitForChild)\s*\(\s*["']([^"']+)["'][^)]*\)\s*;?\s*$/.exec(value), path = /^(?:game|workspace|[A-Za-z_]\w*)(?:\.\w+|\[\s*["'][^"']+["']\s*\])+\s*;?\s*$/.exec(value.trim()); own.delete(word); named.set(word, find ? find[1] : path ? last(value.replace(/["'\s;]/g, c => c === "'" ? '"' : c === '"' ? '"' : '')) : word);
  }
  const ours = who => { // is this something the AI made?
    who = who.trim(); if (/^[A-Za-z_]\w*$/.test(who)) return own.has(who) || named.has(who) && named.get(who) !== who && mine(named.get(who)); const find = /(?:FindFirstChild|WaitForChild)\s*\(\s*["']([^"']+)["'][^)]*\)$/.exec(who); return own.has(who.split(/[.:[]/)[0]) || mine(find ? find[1] : last(who));
  };
  for (const m of code.matchAll(/\bfor\s+\w+\s*,\s*(\w+)[^\n]*?\bin\s+(?:i?pairs\s*\(\s*)?([^\n]+?)\s*:\s*Get(?:Children|Descendants)\s*\(/g)) { named.delete(m[1]); own.delete(m[1]); if (ours(m[2])) own.add(m[1]); } // what is inside its own things is its own too
  for (const m of code.matchAll(/\s*(?::\s*(?:Destroy|Remove|ClearAllChildren)\s*\(|\.Parent\s*=\s*nil\b)/g)) {
    const who = before(code, m.index); if (!who || ours(who)) continue; const word = /^[A-Za-z_]\w*$/.test(who), name = word ? named.get(who) || '' : last(/(?:FindFirstChild|WaitForChild)\s*\(\s*["']([^"']+)["'][^)]*\)$/.exec(who)?.[1] || who);
    return /^(workspace|game)$/i.test(name || who) ? 'everything in your game' : /^[\w ]+$/.test(name) && name !== who ? name : word || !name ? 'things in your game' : /^[\w ]+$/.test(name) ? name : 'things in your game';
  }
  const late = /Debris\s*:\s*AddItem\s*\(\s*([A-Za-z_]\w*)/.exec(code); return late && !own.has(late[1]) && !mine(named.get(late[1]) || '') ? named.get(late[1]) || late[1] : '';
}
function live(code, made, place) { // code that runs right now, in your open place
  const t = bare(code), any = anywhere(t); if (any) return any;
  if (/:\s*(SetAsync|UpdateAsync|IncrementAsync|RemoveAsync|RemoveVersionAsync|SetAsyncs?)\s*\(/.test(t)) return 'It changes saved data of your players.';
  if (/:\s*(PublishAsync|Teleport\w*|BanAsync|Kick)\s*\(/.test(t)) return 'It can reach players who are in your game now.';
  if (/SavePlace|PublishAs|:\s*(Create|Save)\w*Async\s*\(|CreateAsset/.test(t)) return 'It saves or uploads something to your Roblox account.';
  if (place && place !== 'Edit') return ''; const lost = gone(t, made); /* what is gone while playing comes back after */ return lost ? `It deletes ${lost}, which Roshift didn’t make in this chat.`.replace('things in your game, which Roshift didn’t make in this chat', 'things in your game').replace('everything in your game, which Roshift didn’t make in this chat', 'everything in your game') : '';
}
// ctx: { made, blender, source(path), uploads }. made: what the AI made in this chat. uploads: you already said yes to uploads in this answer
function judge(name, a, ctx) {
  a ||= {}; const made = ctx.made || new Set();
  if (name === 'execute_luau') return live(a.code, made, a.data_model);
  if (name === 'multi_edit') {
    const edits = Array.isArray(a.edits) ? a.edits : [], any = anywhere(bare(edits.map(e => e?.new_string || '').join('\n'))); if (any) return any;
    const now = ctx.source?.(a.path) || ''; if (!now || made.has(whole(a.path))) return ''; const size = t => String(t || '').split('\n').filter(l => l.trim()).length, was = size(now), less = edits.reduce((n, e) => n + size(e?.old_string) - size(e?.new_string), 0);
    return was >= 30 && less > was * .6 ? `It takes away most of ${last(a.path)}, which Roshift didn’t write in this chat.` : '';
  }
  if (name === 'edit_instances') { const lost = (a.changes || []).filter(c => c?.action === 'delete' && !made.has(whole(c.path))); return lost.length ? `It deletes ${lost.length > 3 ? lost.length + ' things' : lost.map(c => last(c.path) || 'something').join(', ')}, which Roshift didn’t make in this chat.` : ''; }
  if (name === 'playtest') { for (const c of a.checks || []) { const code = [c?.expect, ...(c?.steps || []).filter(s => s?.tool === 'execute_luau').map(s => s.args?.code)].map(bare).join('\n'), any = anywhere(code) || (/:\s*(SetAsync|UpdateAsync|IncrementAsync|RemoveAsync)\s*\(/.test(code) ? 'Its test code changes saved data of your players.' : ''); if (any) return any; } return ''; }
  if (name === 'insert_asset') return a.allow_scripts ? 'Its scripts will be on, and models can hide harmful ones.' : '';
  if (/^make_(voice|sound|music)$/.test(name)) return 'credits';
  if (name === 'connect_blender') return ctx.blender ? '' : 'opens';
  if (name === 'export_blender') return 'files'; if (name === 'undo_redo') return a.also_theirs ? 'That can also take back something you did yourself.' : '';
  if (name === 'vfx_gen' && a.action === 'export') return 'files';
  if (UP.has(name)) { // goes up to your Roblox account. One yes is enough for a whole answer
    const goes = name === 'import_assets' ? (a.items || []).some(i => i?.file) : name === 'generate_animation' ? !!a.publish : ['animation_to_studio', 'make_ability'].includes(name) ? a.publish !== false : name === 'vfx_gen' ? ['create', 'edit', 'retry'].includes(a.action) : true;
    return goes && !ctx.uploads ? 'upload' : '';
  }
  return '';
}
function remember(made, name, a, result) { // what the AI just made, so it may take it away again
  const add = p => { if (p) { made.add(whole(p)); made.add('name ' + last(p).toLowerCase()); } }; a ||= {};
  if (name === 'multi_edit' && (result?.created || (a.edits || []).every(e => !e?.old_string))) add(result?.path || a.path);
  else if (name === 'edit_instances') for (const c of a.changes || []) { if (c?.action === 'create') add(`${c.parent || c.path || ''}.${c.name || c.class_name}`); }
  else if (name === 'execute_luau') { const t = bare(a.code); for (const m of t.matchAll(/([A-Za-z_]\w*)\s*(?::\s*[\w.]+\s*)?=\s*Instance\.new\s*\([^)]*\)/g)) { const n = new RegExp(`\\b${m[1]}\\.Name\\s*=\\s*["']([^"']+)["']`).exec(t); if (n) made.add('name ' + n[1].toLowerCase()); } }
  else if (/^(generate_|insert_asset|add_sounds|blender_to_studio|rig_to_studio|figma_to_studio|sound_to_studio|vfx_gen|make_ability|import_assets)/.test(name)) { for (const p of [result?.path, ...(Array.isArray(result?.paths) ? result.paths : []), ...(Array.isArray(result?.added) ? result.added.map(x => x?.path) : []), ...(Array.isArray(result?.items) ? result.items.map(x => x?.path) : [])]) if (typeof p === 'string') add(p); }
  return made;
}
module.exports = { judge, remember, UP };
