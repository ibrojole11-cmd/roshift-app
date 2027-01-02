// node test/focus.test.js: does the AI get the right word at the right moment, and not too often?
const F = require('../content/focus.js'); let good = 0, bad = 0; const ok = (n, v, more) => { v ? good++ : (bad++, console.log('FAIL', n, more ?? '')); };
const reads = new Set(['script_read', 'search_game_tree', 'update_tasks', 'skill', 'ask_question', 'look_blender']), c = (name, more = {}) => ({ name, bad: false, ...more });
const go = (f, calls, o = {}) => F.steer(f, { calls, reads, open: null, built: 3, ...o });
let f = F.begin('make a shop with a sword, a shield and saving'), out = [];
for (let i = 0; i < 40; i++) out.push(go(f, [c('edit_instances')], { open: ['Shape the shop', 'Make the menu'] }));
ok('reminded of the goal now and then', out.filter(Boolean).length === 2 && /a sword, a shield/.test(out.find(Boolean)) && /Now: Shape the shop\. After that 1 more/.test(out.find(Boolean)), out.filter(Boolean));
f = F.begin('a shop'); out = [0, 1, 2, 3, 4].map(() => go(f, [c('run_blender', { bad: true })]));
ok('three misses in a row with one tool', !out[0] && !out[1] && /run_blender has now failed 3 times/.test(out[2]) && !out[3], out);
f = F.begin('a shop'); out = [1, 0, 1, 0, 1, 0].map(b => go(f, [c('run_blender', { bad: !!b })])); ok('a hit in between starts over', !out.some(Boolean), out);
f = F.begin('a shop'); out = Array.from({ length: 6 }, () => go(f, [c('multi_edit', { path: 'game.X' })])); ok('patch on patch', /changed game\.X 6 times/.test(out[5]) && !out.slice(0, 5).some(Boolean), out);
f = F.begin('a shop'); out = Array.from({ length: 10 }, (_, i) => go(f, [c(i === 4 ? 'playtest' : 'multi_edit', { path: 'game.X' })])); ok('playing in between is fine', !out.some(Boolean), out);
f = F.begin('a shop'); out = Array.from({ length: 7 }, () => go(f, [c('script_read')])); ok('only looking', /7 steps of only looking/.test(out[6]), out);
f = F.begin('what does this do?'); out = Array.from({ length: 30 }, () => go(f, [c('script_read')], { built: 0 })); ok('a question is left alone', !out.some(Boolean), out);
f = F.begin('a shop with a sword and it must save'); let w = go(f, [c('update_tasks')], { open: [] }); ok('list done: back to their wishes', /your list is done/.test(w) && /a sword and it must save/.test(w), w); ok('only once', !go(f, [c('update_tasks')], { open: [] }));
f = F.begin('x'.repeat(9000)); w = go(f, [c('update_tasks')], { open: [] }); ok('a very long message is cut', w.length < 2200, w.length);
f = F.begin(undefined); ok('no text, only a picture', typeof go(f, [c('edit_instances')]) === 'string');
console.log(`focus: ${good} good, ${bad} bad`); process.exit(bad ? 1 : 0);
