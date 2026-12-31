// The task list the AI makes for a bigger job. You see it in the chat, and it ticks things off as it goes.
const PER_LIST = 20, MOST = 100; // a longer job goes on in a second list
const lists = new Map(); // chat -> { title, tasks: [{ text, state }] }
const tidy = t => { t = String(t ?? '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim(); return t.length > 110 ? t.slice(0, 109) + '…' : t; };
const same = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');

function update(chat, { title, tasks, add, done, doing }) {
  const old = lists.get(chat), list = tasks?.length || !old && add?.length ? { title: '', tasks: [] } : old && { title: old.title, tasks: old.tasks.map(t => ({ ...t })) };
  if (!list) throw Error('There is no task list yet. Send tasks to make one.');
  if (tasks?.length) for (const t of tasks) { const text = tidy(t.text); if (text) list.tasks.push({ text, state: t.state || (old?.tasks.some(o => o.state === 'done' && same(o.text) === same(text)) ? 'done' : 'waiting') }); } // rewriting the list doesn't lose what is finished
  for (const t of add || []) { const text = tidy(t); if (text) list.tasks.push({ text, state: 'waiting' }); }
  if (title) list.title = tidy(title);
  if (!list.tasks.length) throw Error('The list is empty. Send at least one task with a text.');
  if (list.tasks.length > MOST) throw Error(`That is ${list.tasks.length} tasks. ${MOST} is the most. Put small ones together.`);
  const at = n => { const t = list.tasks[n - 1]; if (!t) throw Error(`There is no task ${n}. The list has ${list.tasks.length}.`); return t; }, left = [];
  for (const n of done || []) at(n).state = 'done';
  if (doing != null) { const now = at(doing); list.tasks.forEach((t, i) => { if (t.state === 'doing' && t !== now) { t.state = 'waiting'; left.push(i + 1); } }); now.state = 'doing'; }
  let seen = false; for (const t of list.tasks) if (t.state === 'doing') { if (seen) t.state = 'waiting'; seen = true; } // one at a time
  if (!seen) { const next = list.tasks.find(t => t.state === 'waiting'); if (next) next.state = 'doing'; }
  lists.delete(chat); lists.set(chat, list); while (lists.size > 60) lists.delete(lists.keys().next().value);
  return { list, left };
}
function answer({ list, left }, fresh) { // what the AI reads
  const open = list.tasks.flatMap((t, i) => t.state === 'done' ? [] : [`${i + 1}. ${t.text}`]), now = list.tasks.findIndex(t => t.state === 'doing');
  return { done: list.tasks.length - open.length, total: list.tasks.length, ...(list.tasks.length > PER_LIST && { lists: Math.ceil(list.tasks.length / PER_LIST) }), ...(now >= 0 && { doing: `${now + 1}. ${list.tasks[now].text}` }), ...(open.length && { still_open: fresh ? open : open.slice(0, 4) }),
    ...(left.length && { note: `Task ${left.join(' and ')} went back to waiting, because it wasn’t marked done.` }), ...(!open.length && { note: 'Everything on the list is done. Give the result one last honest check, then tell the person.' }) };
}
const open = chat => (lists.get(chat)?.tasks || []).filter(t => t.state !== 'done').map(t => t.text);
module.exports = { PER_LIST, MOST, update, answer, open };
