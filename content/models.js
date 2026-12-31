// What fits each model. They all share the same rules, tools, knowledge and checks. Only how much they get at once, and a few words, are different.
// cards: texts from knowledge/ with one message. map: letters for the overview of the game. code: letters of the game's own scripts. rounds: how often finished scripts go back to be fixed. note: goes after the rules
const QUICK = { cards: 3, map: 2800, code: 7000, rounds: 2, note: `How to go about it
- Decide quickly and build. Don't look at the same thing twice.
- Write each script whole and finished in one multi_edit, and send several in the same message.
- Copy exact names from <project>. For a class, property or function you aren't sure of, use look_up instead of guessing.` };
const STRONG = { cards: 3, map: 4200, code: 16000, rounds: 2, note: '' };
const LIST = { 'test-model': QUICK, 'shift-pulsar': QUICK, 'claude-haiku-5-5': QUICK, 'gpt-6-luna': QUICK, 'shift-ultra': STRONG, 'claude-sonnet-5-6': STRONG, 'claude-opus-5-6': { ...STRONG, cards: 4, code: 24000 }, 'claude-fable-5-2': { ...STRONG, cards: 4, code: 24000 }, 'gpt-6.3-astra': { ...STRONG, cards: 4, code: 24000 }, 'gpt-6.2-sol': STRONG, 'gpt-6.1-terra': STRONG };
module.exports = { names: Object.keys(LIST), fit: model => LIST[model] || STRONG };
