// the task list: in order, out of order, back again, and what the person taps
const t = require('../content/tasks.js'); let n = 0, bad = 0; const ok = (name, got, want) => { n++; if (got !== want) { bad++; console.log('FAIL', name, '\n  got ', got, '\n  want', want); } };
const make = (c, k = 5) => t.update(c, { tasks: Array.from({ length: k }, (_, i) => ({ text: 'Task ' + (i + 1) })) });
const full = x => x.list.tasks.map(y => ({ done: 'D', doing: '>', waiting: '-' })[y.state]).join('');
ok('the first one starts', full(make('a')), '>----'); ok('next', full(t.update('a', { done: [1] })), 'D>---');
ok('the AI skips one', full(t.update('a', { doing: 3 })), 'D->--'); ok('on from where it is', full(t.update('a', { done: [3] })), 'D-D>-'); t.update('a', { done: [4] });
ok('the skipped one comes at the end', full(t.update('a', { done: [5] })), 'D>DDD'); ok('back to a finished one', full(t.update('a', { doing: 1 })), '>-DDD'); ok('then on', full(t.update('a', { done: [1] })), 'D>DDD');
make('b'); t.update('b', { done: [1] }); let j = t.jump('b', 4); ok('tapped', full(j), 'D-->-'); ok('says which', /tapped “4\. Task 4”.*go back to “2\. Task 2”/.test(j.note), true); ok('goes back after it', full(t.update('b', { done: [4] })), 'D>-D-');
j = t.jump('b', 2); ok('Skip', full(j), 'D->D-'); ok('says so', /skipped “2\. Task 2”.*Go on with “3\. Task 3”/.test(j.note), true); t.update('b', { done: [3, 5] }); ok('the last one left', full(t.update('b', {})), 'D>DDD'); ok('nothing to skip to', t.jump('b', 2), null);
j = t.jump('b', 1); ok('Redo', full(j), '>-DDD'); ok('wants it better', /want it better/.test(j.note), true); for (const x of [0, -1, 9, NaN, 1.5, 'x']) ok('no task ' + x, t.jump('b', x), null); ok('no list', t.jump('zz', 1), null);
ok('open ones', t.open('b').length, 2); make('b', 2); ok('a new list forgets the old tap', full(t.update('b', { done: [1] })), 'D>');
console.log(`tasks ${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
