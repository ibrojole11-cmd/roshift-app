# How Roshift's AI is measured

Ten fixed requests, given to the real app code with a pretend Roblox Studio. The real plugin runs inside it. Each answer is scored by fixed rules.

- `tasks.json` the ten requests, and how many steps each one gets
- `rubric.js`, `score.js` the rules. They were written and locked (`locked.sha256`) before the first answer
- `fixture/`, `studio.luau` the pretend game, with faults put in on purpose, and the pretend Studio
- `old/` what version 1.1.6 answered on 31 December 2026: the replies, every step, and the game before and after. `base.sha256` holds the fingerprints. Never change these files.
- `run.js` runs the tasks. It needs Lune (https://github.com/lune-org/lune) and the paths at its top set for your computer
- `report/` makes the side-by-side report from the saved runs. `frozen-content.sha256` holds the fingerprints of the upgraded app, taken before its first test

Worth knowing when you read a score: every task ran once, and the same model can answer differently the next time. The rules check what is in the code and whether it compiles. They don't play the game.
