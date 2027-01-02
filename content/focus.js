// Keeps the AI on its goal in a long job, and notices when it is stuck. What it says goes next to a tool answer that is sent anyway, so it costs no extra step.
const ONE = 220, ALL = 1400, LOOKS = 7, FAILS = 3, PATCHES = 6, EVERY = 14, GAP = 4; // letters of their message, steps of only looking, misses in a row with one tool, edits of one script, steps between reminders, steps between two notes
const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const begin = asked => ({ asked: String(asked || ''), step: 0, last: -9, goal: 0, looks: 0, miss: new Map(), edits: new Map(), closed: false });

// step: { calls: [{ name, path, bad }], reads: Set of tools that only look, open: tasks that are left or null without a list, built: steps that changed something }
function steer(f, { calls, reads, open, built }) {
  f.step++; const note = t => { f.last = f.step; return `\n(Note from Roshift: ${t})`; };
  for (const c of calls) {
    if (c.bad) f.miss.set(c.name, (f.miss.get(c.name) || 0) + 1); else f.miss.delete(c.name);
    if (c.name === 'multi_edit' && c.path && !c.bad) f.edits.set(c.path, (f.edits.get(c.path) || 0) + 1);
    if (c.name === 'playtest' && !c.bad) f.edits.clear();
  }
  f.looks = calls.every(c => reads.has(c.name) && !['update_tasks', 'skill', 'ask_question'].includes(c.name)) ? f.looks + 1 : 0;
  // everything is ticked off: the moment to hold the result against what they asked
  if (open && !open.length && !f.closed && built >= 2 && calls.some(c => c.name === 'update_tasks' && !c.bad)) {
    f.closed = true; f.goal = f.step;
    return note(`your list is done. Before you finish, hold the result against their message, one wish at a time: “${cut(f.asked, ALL)}”. Is each one really there, and did you see it work or look right? Did anything else in their game change that they didn’t ask for? Do now what is missing. What you couldn’t check, say honestly.`);
  }
  if (f.step - f.last < GAP) return '';
  const stuck = [...f.miss].find(([, n]) => n >= FAILS);
  if (stuck) { f.miss.delete(stuck[0]); return note(`${stuck[0]} has now failed ${stuck[1]} times in a row. Stop trying variations. What are you taking for granted that may be wrong? Look at the real state once, then reach the same goal another way.`); }
  const patched = [...f.edits].find(([, n]) => n >= PATCHES);
  if (patched) { f.edits.delete(patched[0]); return note(`you changed ${cut(patched[0], 80)} ${patched[1]} times now without playing it. Patches on patches hide the cause. Read it once from top to bottom, decide what this script should do, write the weak piece clean, and play it.`); }
  if (f.looks >= LOOKS && built) { f.looks = 0; return note(`that were ${LOOKS} steps of only looking. You know enough to decide. Do the next thing now${open?.length ? `: ${cut(open[0], 90)}` : ''}, and look again when something has changed.`); }
  if (f.step - f.goal >= EVERY && built) {
    f.goal = f.step; return note(`the goal, in their words: “${cut(f.asked, ONE)}”.${open?.length ? ` Now: ${cut(open[0], 90)}.${open.length > 1 ? ` After that ${open.length - 1} more.` : ''}` : ''} Does your next step bring that closer? Leave out what they didn’t ask for.`);
  }
  return '';
}
module.exports = { begin, steer };
