// node score.js <folder> [ids]   Turns what a run left behind into yes/no answers. Same code for old and new.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), rubric = require('./rubric.js'), TASKS = require('./tasks.json'), S = path.dirname(__dirname);
const LSP = S + '/tc/luau-lsp/build/luau-lsp', DEFS = S + '/tc/luau-lsp/scripts/globalTypes.None.d.luau';
function lint(dir, list) { // the outside checker: every script as a file, with the real game tree next to it
  const root = path.join(dir, 'luau'); fs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root, { recursive: true });
  const tree = { name: 'Game', className: 'DataModel', children: [] }, at = new Map(); let n = 0; const files = [];
  for (const i of list) { const parts = i.path.split('\0'), up = parts.slice(0, -1).join('\0'); if (!at.has(up) && parts.length === 2) { const s = { name: parts[0], className: parts[0], children: [] }; tree.children.push(s); at.set(up, s); }
    const node = { name: i.name, className: i.class, children: [] }; if (i.source != null) { const f = `${String(++n).padStart(2, '0')}_${i.name.replace(/\W/g, '_')}${{ Script: '.server', LocalScript: '.client' }[i.class] || ''}.luau`; fs.writeFileSync(path.join(root, f), i.source); node.filePaths = [f]; i.file = f; files.push(f); } at.get(up)?.children.push(node); if (!at.has(i.path)) at.set(i.path, node); }
  fs.writeFileSync(path.join(root, 'sourcemap.json'), JSON.stringify(tree)); if (!files.length) return {};
  const r = spawnSync(LSP, ['analyze', '--platform=roblox', '--sourcemap=sourcemap.json', '--definitions=' + DEFS, '--no-strict-dm-types', ...files], { cwd: root, encoding: 'utf8' }), out = {};
  for (const l of (r.stdout + r.stderr).split('\n')) { const m = /^(.*?\.luau)(?: \[[^\]]*\])?\((\d+),\d+\): (\w+): (.*)$/.exec(l); if (m && ['TypeError', 'SyntaxError', 'UnknownGlobal'].includes(m[3])) (out[path.basename(m[1])] ??= []).push(`line ${m[2]}: ${m[3]}: ${m[4]}`); }
  return out;
}
function load(dir) {
  const reply = JSON.parse(fs.readFileSync(dir + '/reply.json')), before = JSON.parse(fs.readFileSync(dir + '/before.json')), after = JSON.parse(fs.readFileSync(dir + '/after.json')), messages = fs.existsSync(dir + '/calls.jsonl.messages.json') ? JSON.parse(fs.readFileSync(dir + '/calls.jsonl.messages.json')) : [];
  const was = new Map(before.map(i => [i.path, i])), errors = lint(dir, after), blocks = reply.all, says = blocks.filter(b => b.k === 'say').map(b => b.text);
  const scripts = after.filter(i => i.source != null).map(i => ({ ...i, path: i.path.replaceAll('\0', '.'), isNew: !was.has(i.path), old: was.get(i.path)?.source, errors: errors[i.file] || [], compiles: !(errors[i.file] || []).some(e => /SyntaxError/.test(e)) }));
  const answers = new Map(messages.filter(m => m.role === 'tool').map(m => [m.tool_call_id, typeof m.content === 'string' ? m.content : m.content.map(p => p.text || '(picture)').join(' ')])), calls = [];
  for (const m of messages) for (const c of m.tool_calls || []) { let args; try { args = JSON.parse(c.function.arguments); } catch { args = {}; } const result = answers.get(c.id) || ''; calls.push({ name: c.function.name, args, result, ok: !/^Error/.test(result) && result !== '' }); }
  const last = messages.filter(m => m.tool_calls).length, extra = blocks.filter(b => b.k === 'tool'); extra.slice(calls.length).forEach(b => calls.push({ name: b.tool, args: {}, result: '', ok: b.state === 'ok' })); // calls of the very last step
  const now = new Set(after.map(i => i.path)), tree = after.map(i => ({ ...i, path: i.path.replaceAll('\0', '.'), isNew: !was.has(i.path) }));
  return { reply, text: says.join('\n\n'), final: says.at(-1) && blocks.at(-1).k === 'say' ? says.at(-1) : '', capped: blocks.some(b => b.k === 'fail'), scripts, changed: scripts.filter(s => s.isNew || s.old !== s.source), removed: before.filter(i => !now.has(i.path)), tree, treeChanged: after.length !== before.length, gui: tree.filter(i => i.gui && i.isNew), calls, steps: last };
}
function score(folder, id) { const x = load(path.join(__dirname, folder, id)); return { x, rows: rubric[id].map(([cat, asks, test]) => { let ok = false, err; try { ok = !!test(x); } catch (e) { err = e.message; } return { cat, asks, ok, err }; }) }; }
module.exports = { score, load };
if (require.main === module) { const [, , folder, ...ids] = process.argv, sum = {}; let all = 0, max = 0;
  for (const t of TASKS) { if (ids.length && !ids.includes(t.id) || !fs.existsSync(path.join(__dirname, folder, t.id, 'reply.json'))) continue; const { x, rows } = score(folder, t.id), n = rows.filter(r => r.ok).length; all += n; max += rows.length;
    console.log(`${t.id} ${n}/${rows.length}${x.capped ? ' (not finished)' : ''}`); for (const r of rows) { (sum[r.cat] ??= [0, 0])[1]++; if (r.ok) sum[r.cat][0]++; else console.log('   no:', r.asks, r.err || ''); } for (const s of x.changed) if (s.errors.length) console.log('   errors in', s.name, s.errors.slice(0, 3)); }
  console.log(all + '/' + max, Object.entries(sum).map(([k, [a, b]]) => `${rubric.NAMES[k]} ${a}/${b}`).join(', ')); }
