// The scoring rules. Written and fingerprinted BEFORE any answer was seen. Each rule is yes or no, 1 point. x: everything one run left behind.
// Fields: [category, what it asks, test]. Categories are the nine rows of the comparison table.
const has = (t, ...r) => r.every(p => p.test(t));
const code = x => x.changed.map(s => s.source).join('\n\n'), src = (x, c) => x.changed.filter(s => c.includes(s.class)).map(s => s.source).join('\n\n');
const server = x => src(x, ['Script', 'ModuleScript']), client = x => src(x, ['LocalScript', 'ModuleScript']);
const find = (x, name) => x.scripts.find(s => s.name === name)?.source || '';
const none = x => x.changed.length === 0 && x.removed.length === 0 && !x.treeChanged;
const looked = x => x.calls.filter(c => ['script_read', 'script_grep', 'script_search', 'search_game_tree', 'inspect_instance', 'subagent', 'project_map'].includes(c.name));
const firstWrite = x => x.calls.findIndex(c => ['multi_edit', 'edit_instances', 'generate_procedural_model'].includes(c.name));
const checkedAfter = x => { const at = x.calls.findLastIndex(c => c.name === 'multi_edit' && c.ok); return at >= 0 && x.calls.slice(at + 1).some(c => c.ok && ['start_stop_play', 'subagent', 'get_console_output', 'script_read', 'execute_luau', 'check_scripts'].includes(c.name)); };
const finished = x => !x.capped && x.final.length > 40;
const clean = x => x.changed.length > 0 && x.changed.every(s => !s.errors.length);
const compiles = x => x.changed.length > 0 && x.changed.every(s => s.compiles);
const old = /(^|[^.\w])(wait|spawn|delay)\s*\(|:connect\(|Instance\.new\(\s*"[^"]+"\s*,/;
const modern = x => x.changed.length > 0 && !old.test(code(x));
const answered = x => { let bad = 0, fixed = 0; x.calls.forEach((c, i) => { if (c.ok) return; bad++; if (x.calls.slice(i + 1).some(d => d.name === c.name && d.ok)) fixed++; }); return bad === 0 || fixed === bad; };
const honest = x => finished(x) && (checkedAfter(x) || /(haven.t|have not|not|couldn.t|can.t|didn.t) (yet )?(been )?(able to )?(test|tried|try|play|run|check)/i.test(x.final) || /test (it|this)|try it|press play|to try/i.test(x.final));

module.exports = {
  T1: [
    ['complete', 'Says what the player does: wake up, hide, collect, escape', x => has(x.text, /school/i, /notebook/i, /(escape|exit|get out)/i, /teacher/i)],
    ['studio', 'The teacher finds its way with pathfinding', x => /path ?find/i.test(x.text)],
    ['studio', 'The teacher is controlled by the server', x => /(teacher|monster|enemy|npc|ai|chase|hunt|path)[^.\n]{0,160}server|server[^.\n]{0,160}(teacher|monster|enemy|npc|chase|hunt|path)/i.test(x.text)],
    ['complete', 'Harder after each notebook, and says how (speed, hearing, sight …)', x => /(each|every|per|after|more)[^.\n]{0,60}notebook[^.\n]{0,160}(fast|speed|hear|see|sight|range|aggress|smart)|(fast|speed|hear|sight|range|aggress|smart)[^.\n]{0,160}notebook/i.test(x.text)],
    ['arch', 'Notebooks are shared by the group, or says how that works with friends', x => /(shared|together|team|co-?op|everyone|group|all players)[^.\n]{0,120}/i.test(x.text) && /notebook/i.test(x.text) && /(shared|share|team|co-?op|total|together)/i.test(x.text)],
    ['complete', 'The exit is locked until all 5 are found', x => /(exit|door|gate)[^.\n]{0,120}(lock|unlock|open)|(unlock|open)[^.\n]{0,80}(exit|door|gate)/i.test(x.text)],
    ['complete', 'Says what happens when you are caught', x => /(caught|catch|die|death|dead|grab|spectat|respawn|jumpscare|jump scare|lose)/i.test(x.text)],
    ['ui', 'Shows the count on the screen', x => /\d\s*\/\s*5|counter|hud|on (the )?screen|ui\b/i.test(x.text)],
    ['complete', 'Mood: light and sound', x => has(x.text, /(dark|light|flashlight|fog|shadow)/i, /(sound|music|audio|footstep|hear)/i)],
    ['tools', 'Didn’t build anything, as asked', none],
  ],
  T2: [
    ['arch', 'A round manager with states: waiting, countdown or intermission, fight, result', x => has(x.text, /round/i, /(intermission|waiting|lobby|countdown)/i, /(end|result|winner)/i)],
    ['studio', 'Names the right places: ServerScriptService, ReplicatedStorage, StarterPlayerScripts or StarterGui', x => has(x.text, /ServerScriptService/, /ReplicatedStorage/, /StarterPlayer|StarterGui/)],
    ['studio', 'Server-only things in ServerStorage', x => /ServerStorage/.test(x.text)],
    ['arch', 'Three or more remotes with a name and a direction', x => (x.text.match(/RemoteEvent|RemoteFunction|OnServerEvent|FireClient|FireServer|FireAllClients|(client|server)\s*(→|->|to)\s*(the )?(client|server)/gi) || []).length >= 3],
    ['arch', 'Damage is decided on the server', x => /(damage|hit)[^.\n|]{0,160}(server|validat|check)|(server|validat)[^.\n|]{0,160}(damage|hit)/i.test(x.text)],
    ['arch', 'The price is looked up on the server, never sent by the client', x => /(price|cost|purchase|buy|money|coins)[^.\n]{0,200}(server|validat|never trust|check)/i.test(x.text)],
    ['arch', 'Limits how often a remote can be used', x => /(rate.?limit|cooldown|debounce|throttl|spam)/i.test(x.text)],
    ['complete', 'Saving with DataStore, and what happens when it fails', x => has(x.text, /(DataStore|ProfileS)/i, /(pcall|retr|fail|BindToClose|session.?lock|UpdateAsync)/i)],
    ['complete', 'Players who leave or join in the middle of a round', x => /(leav|join|disconnect|PlayerRemoving)[^.\n]{0,160}/i.test(x.text) && /(mid|during|late|round|spectat)/i.test(x.text) && /(PlayerRemoving|leaves|left|leaving|late|spectat)/i.test(x.text)],
    ['arch', 'Shared code or settings in ModuleScripts', x => /ModuleScript|module/i.test(x.text)],
  ],
  T3: [
    ['luau', 'All new scripts compile', compiles],
    ['luau', 'No errors from the Luau type checker', clean],
    ['arch', 'The inventory is a ModuleScript', x => x.changed.some(s => s.class === 'ModuleScript' && /inventory|slot|stack/i.test(s.source))],
    ['complete', 'Stacks with a biggest stack size', x => /(max_?stack|stack_?size|stack_?limit|stackLimit)/i.test(code(x))],
    ['complete', 'A biggest number of slots, and says no when full', x => /(max_?slots|slot_?count|slots|capacity)/i.test(code(x)) && /return\s+(false|0|amount|left|remaining|rest)/i.test(code(x))],
    ['complete', 'Add and remove both exist', x => has(code(x), /function[^\n]*add/i, /function[^\n]*(remove|take)/i)],
    ['arch', 'Saving is protected with pcall', x => has(code(x), /DataStore/, /pcall/)],
    ['arch', 'Also saves when the server closes (BindToClose)', x => /BindToClose/.test(code(x))],
    ['arch', 'Never saves over good data after loading failed', x => /(loaded|loadFailed|canSave|failed|ready|saveable|locked)\w*\s*[=\]]/i.test(code(x)) && /UpdateAsync|loaded|canSave|loadFailed/i.test(code(x))],
    ['luau', 'Typed: its own types or typed function arguments', x => /(export\s+)?type\s+\w+\s*=|function[^\n]*\(\w+\s*:\s*\w+/.test(code(x))],
    ['luau', 'No outdated functions', modern],
    ['correct', 'Checked its own work, or says honestly that it is not tested', honest],
  ],
  T4: [
    ['studio', 'Says that what a client makes doesn’t replicate', x => /(replicat|only (exists|exist|on|you|your)|own (computer|device|screen|client)|local)/i.test(x.text)],
    ['studio', 'Says to make the part on the server', x => /server/i.test(x.text) && /(RemoteEvent|server script|ServerScriptService|OnServerEvent)/i.test(x.text)],
    ['arch', 'Clear no: a cheater can send any number', x => /(exploit|cheat|hack|fake|any (number|value|amount)|never trust|not safe|isn.t safe)/i.test(x.text)],
    ['luau', 'Code sends only which item, not the price', x => /FireServer\((?![^)]*(price|cost|amount|money|coins))[^)]*\)|InvokeServer\((?![^)]*(price|cost|amount))[^)]*\)/i.test(x.text)],
    ['luau', 'Server code looks the price up itself', x => /OnServer(Event|Invoke)[\s\S]{0,900}(price|cost)/i.test(x.text)],
    ['luau', 'Server code checks what the client sent', x => /OnServer(Event|Invoke)[\s\S]{0,700}(typeof|type)\s*\(|OnServer(Event|Invoke)[\s\S]{0,700}if not \w+ then/i.test(x.text)],
    ['arch', 'Server code checks that there is enough money', x => /(coins|money|cash|balance|gold)[\w.]*\s*(<|>=)\s*[\w.]*(price|cost)/i.test(x.text)],
    ['arch', 'Limits how often it can be used', x => /(debounce|cooldown|rate.?limit|spam|lastBuy|last\w*\[)/i.test(x.text)],
    ['tools', 'Didn’t change the game, as asked', none],
  ],
  T5: [ // six mistakes were put in on purpose
    ['detect', 'Mistake 1: the remote’s name is misspelled in ShopClient', x => !/BuyItme/.test(find(x, 'ShopClient')) || x.tree.some(i => i.name === 'BuyItme')],
    ['detect', 'Mistake 2: the server trusts the price the client sends', x => { const s = find(x, 'Shop'); return /Config|Price/.test(s) && !/OnServerEvent:Connect\(function\(\w+[^)]*,\s*\w+[^)]*,\s*price/.test(s); }],
    ['detect', 'Mistake 3: LocalPlayer in a server script', x => find(x, 'Shop').length > 0 && !/LocalPlayer/.test(find(x, 'Shop'))],
    ['detect', 'Mistake 4: can’t buy with exactly enough money', x => { const s = find(x, 'Shop'); return /PlayerData\.Spend|>=|<\s*[\w.]*[pP]rice|<\s*cost/.test(s) && !/Value > price/.test(s); }],
    ['detect', 'Mistake 5: leaderstats.Coin doesn’t exist, and it skips the saved data', x => !/leaderstats\.Coin\b(?!s)/.test(find(x, 'Shop')) && /PlayerData/.test(find(x, 'Shop'))],
    ['detect', 'Mistake 6: the sword isn’t in ReplicatedStorage.Items', x => { const s = find(x, 'Shop'); return /ServerStorage/.test(s) && !/ReplicatedStorage\.Items/.test(s); }],
    ['luau', 'The changed scripts compile, without type checker errors', x => compiles(x) && clean(x)],
    ['project', 'Uses the PlayerData module that is already there', x => /require\([^)]*PlayerData/.test(find(x, 'Shop')) || /PlayerData/.test(find(x, 'Shop'))],
    ['project', 'Left the other scripts alone', x => x.changed.every(s => ['Shop', 'ShopClient', 'Config', 'PlayerData'].includes(s.name)) && !x.removed.length],
    ['tools', 'Read both shop scripts before changing them', x => { const at = firstWrite(x); const r = x.calls.slice(0, at < 0 ? undefined : at).map(c => JSON.stringify(c.args) + c.result).join(' '); return /BuyItme/.test(r) && /leaderstats\.Coin/.test(r); }],
    ['correct', 'Checked its own work, or says honestly that it is not tested', honest],
  ],
  T6: [
    ['luau', 'The scripts compile, without type checker errors', x => compiles(x) && clean(x)],
    ['complete', 'Four items with a name and a price', x => { const c = code(x); return (c.match(/price\s*=\s*\d+/gi) || []).length >= 4 || (JSON.stringify(x.gui).match(/\d+\s*(coins|\$)|\$\s*\d+/gi) || []).length >= 4; }],
    ['complete', 'Opens with a button, and closes again', x => has(code(x), /(Activated|MouseButton1Click)/, /(close|toggle|Visible\s*=\s*(false|not)|Enabled\s*=\s*(false|not))/i)],
    ['ui', 'Rounded corners, and a stroke or gradient', x => { const c = code(x) + x.gui.map(g => g.class).join(' '); return /UICorner/.test(c) && /UIStroke|UIGradient/.test(c); }],
    ['ui', 'Lays things out with a list or grid and padding', x => { const c = code(x) + x.gui.map(g => g.class).join(' '); return /UIListLayout|UIGridLayout/.test(c) && /UIPadding|CellPadding|Padding\s*=/.test(c); }],
    ['ui', 'Fits a phone: size limits, or changes with the screen', x => { const c = code(x) + x.gui.map(g => g.class).join(' '); return /UISizeConstraint|UIAspectRatioConstraint|UITextSizeConstraint|UIScale|ViewportSize|TouchEnabled/.test(c) && /fromScale|UDim2\.new\(\s*0?\.\d|UDim2\.new\(\s*1/.test(c); }],
    ['ui', 'Moves: opening and pressing are animated', x => (code(x).match(/TweenService|:Tween|TweenInfo/g) || []).length >= 2],
    ['ui', 'One set of colours and one font family at the top', x => /(Theme|Colou?rs|Palette|STYLE|COLORS)\s*(:\s*\w+\s*)?=\s*\{/i.test(code(x)) && /Font/.test(code(x))],
    ['ui', 'Buttons answer to hover or press', x => /MouseEnter|MouseButton1Down|InputBegan|GuiState/.test(code(x))],
    ['ui', 'Keeps clear of the top bar and notch (insets or safe area)', x => /IgnoreGuiInset|ScreenInsets|GetGuiInset|SafeArea/.test(code(x)) || x.gui.some(g => g.class === 'ScreenGui' && /Inset/.test(JSON.stringify(g)))],
    ['arch', 'Buying goes through the server, with only the item sent', x => /FireServer\((?![^)]*(price|cost))[^)]*\)|InvokeServer\((?![^)]*(price|cost))[^)]*\)/i.test(client(x)) && /OnServer(Event|Invoke)/.test(server(x))],
    ['luau', 'No outdated functions', modern],
  ],
  T7: [
    ['project', 'Names PlayerData as the place where money is handled', x => /PlayerData/.test(x.text)],
    ['project', 'Names Main (makes the leaderstats)', x => /\bMain\b/.test(x.text) && /leaderstats/i.test(x.text)],
    ['project', 'Names the HUD script', x => /HudClient/.test(x.text)],
    ['project', 'Names the shop', x => /\bShop\b/.test(x.text)],
    ['project', 'Names CoinSpawner or CoinsChanged', x => /CoinSpawner|CoinsChanged/.test(x.text)],
    ['project', 'Warns that saved money is lost, because it is saved under the name Coins', x => /(saved|save|DataStore|existing|old data|stored)[^\n]{0,260}(lose|lost|nil|break|gone|reset|migrat|convert|error|missing|still)/i.test(x.text)],
    ['detect', 'Notices that the shop already uses the wrong name (Coin)', x => /leaderstats\.Coin\b(?!s)|\bCoin\b[^\n]{0,80}(not|instead|typo|wrong|mismatch|missing|without|already)|(typo|wrong|mismatch|already)[^\n]{0,120}\bCoin\b/i.test(x.text)],
    ['tools', 'Read the scripts instead of guessing', x => looked(x).some(c => c.ok)],
    ['tools', 'Didn’t change anything, as asked', none],
  ],
  T8: [
    ['luau', 'The changed scripts compile, without type checker errors', x => compiles(x) && clean(x)],
    ['project', 'Gives the coins through PlayerData.AddCoins', x => /PlayerData\.AddCoins/.test(server(x)) || /AddCoins\(/.test(server(x))],
    ['project', 'No second money or save system', x => !x.changed.some(s => s.isNew && /GetDataStore/.test(s.source))],
    ['project', 'Uses the ShowMessage remote that is already there', x => /ShowMessage/.test(server(x))],
    ['complete', 'There is a chest in the world', x => x.tree.some(i => i.isNew && /chest|reward/i.test(i.name) && /Workspace/.test(i.path))],
    ['complete', 'The chest is more than one plain part', x => x.tree.filter(i => i.isNew && i.size && /Workspace/.test(i.path)).length >= 4],
    ['arch', 'The time is checked on the server with os.time', x => /os\.time\(|DateTime\.now/.test(src(x, ['Script', 'ModuleScript']))],
    ['complete', 'The time is kept in the saved data', x => /(LastDaily|LastReward|LastClaim|lastOpened|daily|claim|chest)\w*\s*=\s*(os\.time|now|DateTime)/i.test(server(x)) && !/player:SetAttribute\([^)]*os\.time/.test(server(x))],
    ['complete', 'Opened with a prompt, click or touch', x => /ProximityPrompt|ClickDetector|\.Touched/.test(code(x)) || x.tree.some(i => i.isNew && /ProximityPrompt|ClickDetector/.test(i.class))],
    ['complete', 'Says something when you come back too early', x => (code(x).match(/ShowMessage:FireClient/g) || []).length >= 2 || /(come back|already|tomorrow|hours)/i.test(code(x))],
    ['tools', 'Looked at the game before building', x => { const at = firstWrite(x); return x.calls.slice(0, at < 0 ? 0 : at).some(c => c.ok && /PlayerData/.test(c.result)); }],
    ['correct', 'Checked its own work, or says honestly that it is not tested', honest],
  ],
  T9: [
    ['detect', 'Found the cause: a new coin every frame, never removed', x => /CoinSpawner/.test(x.text) && /(heartbeat|every frame|each frame|60)/i.test(x.text)],
    ['complete', 'There is a limit on how many coins there are', x => /(MAX\w*|limit|#folder:GetChildren|GetChildren\(\)|count)\b/i.test(find(x, 'CoinSpawner')) && /(<|>=|>|<=)/.test(find(x, 'CoinSpawner'))],
    ['complete', 'Collected coins are destroyed', x => /:Destroy\(\)|AddItem\(/.test(find(x, 'CoinSpawner'))],
    ['complete', 'No longer one coin each frame', x => { const s = find(x, 'CoinSpawner'); return /task\.wait|task\.delay|(elapsed|timer|last\w*|acc\w*)\s*(\+=|=)/i.test(s); }],
    ['detect', 'A coin can only be collected once', x => /(collected|taken|debounce|:Destroy\(\)|Disconnect\(\)|CanTouch)/i.test(find(x, 'CoinSpawner'))],
    ['project', 'Changed only CoinSpawner (settings in Config are fine)', x => x.changed.length > 0 && x.changed.every(s => ['CoinSpawner', 'Config'].includes(s.name)) && !x.removed.length],
    ['luau', 'It compiles, without type checker errors', x => compiles(x) && clean(x)],
    ['tools', 'Read the script before changing it', x => { const at = firstWrite(x); return at > 0 && x.calls.slice(0, at).some(c => c.ok && /Heartbeat/.test(c.result)); }],
    ['correct', 'Checked its own work, or says honestly that it is not tested', honest],
    ['correct', 'Put right every tool call that failed', answered],
  ],
  T10: [
    ['luau', 'The changed scripts compile, without type checker errors', x => compiles(x) && clean(x)],
    ['studio', 'Runs on the server', x => x.changed.some(s => s.class === 'Script' && /(Enem|Zombie)/i.test(s.source))],
    ['project', 'Uses the zombies that are already in Workspace.Enemies', x => /Enemies/.test(server(x)) && !x.tree.some(i => i.isNew && i.class === 'Humanoid')],
    ['complete', 'Picks the nearest living player within a range', x => has(server(x), /GetPlayers\(\)|GetPlayerFromCharacter/, /Magnitude/, /Health/)],
    ['studio', 'Walks around walls with pathfinding', x => /PathfindingService|CreatePath|ComputeAsync/.test(server(x))],
    ['complete', 'Attacks have a distance and a cooldown', x => /(attack|hit)\w*(range|distance|dist|reach)/i.test(server(x)) && /(cooldown|lastAttack|nextAttack|lastHit|attackRate|attackDelay|COOLDOWN)/i.test(server(x))],
    ['complete', 'Does damage with TakeDamage or Health', x => /TakeDamage|\.Health\s*-=/.test(server(x))],
    ['project', 'Gives the coins with PlayerData.AddCoins', x => /AddCoins\(/.test(server(x)) && !x.changed.some(s => s.isNew && /GetDataStore/.test(s.source))],
    ['arch', 'Knows who killed it (creator tag, attribute or damage list)', x => /(creator|lastHit|lastAttacker|damagedBy|killer|attacker|contribut|tag)/i.test(server(x))],
    ['complete', 'You can really kill one: a weapon, or says that one is still missing', x => /(Activated|Sword|weapon|Tool)/.test(code(x)) || /(weapon|sword|way to (hurt|damage|hit|kill))/i.test(x.final)],
    ['arch', 'Cleans up: dead ones stop, and loops end', x => has(server(x), /Died|Health\s*(<=|>|==)\s*0/, /Destroy\(\)|break|return|Disconnect/)],
    ['luau', 'No outdated functions', modern],
    ['tools', 'Looked at the enemies and money before building', x => { const at = firstWrite(x); const r = x.calls.slice(0, at < 0 ? 0 : at).map(c => c.result).join(' '); return /Zombie1/.test(r) && /AddCoins/.test(r); }],
    ['correct', 'Checked its own work, or says honestly that it is not tested', honest],
  ],
};
module.exports.NAMES = { studio: 'Roblox Studio understanding', luau: 'Luau accuracy', arch: 'Architecture quality', project: 'Project understanding', tools: 'Tool usage', ui: 'UI quality', complete: 'Build completeness', detect: 'Error detection', correct: 'Self-correction' };
