# Saves

> core/Game.js

**companion:** `lld/room.js`

A game outlives its server: after a restart the games are there again, with their players in them. Each game is one JSON record. What's decided here is when it's written, what is left out of it, and what happens to one that no longer fits.

## A busy game is saved too

The usual way to save after changes is to wait for a quiet moment. A game that changes on every tick never has one, and would never be saved.

- a save lands within a fixed time of the first change, however many follow it
  - new _Companion({ Base: Subject, saves: {} }) captures room then await room.server.gamesLoaded then room.game captures game then setInterval(() => { game.state.turns++; game.save(); }, 5) captures busy then await Bun.sleep(300) then clearInterval(busy) then await room.saved() captures saves -> saves[game.id].state.turns > 0
- what is still waiting is written on the way out
  - new _Companion({ Base: Subject, saves: {} }) captures room then await room.server.gamesLoaded then room.game captures game then await room.moment() then game.addPlayer("Waffles") then await room.server.flush() then await room.saved() captures saves -> saves[game.id].players.length === 1

## A game that's gone stays gone

Loops, fuses and saves all wait on timers, and a timer doesn't know its game was deleted. Those a game starts with `every` and `after` are the game's own, and stop with it.

- a save still waiting when a game is removed doesn't write it back
  - new _Companion({ Base: Subject, saves: {} }) captures room then await room.server.gamesLoaded then room.game captures game then await room.moment() then game.save() then room.server.removeGame(game.id) then await room.moment() then await room.saved() captures saves -> !saves[game.id]
- a removed game's loops and delays never run again, and nothing it says is heard
  - new _Companion({ Base: Subject }) captures room then room.game captures game then await room.play("Waffles") captures waffles then new Array() captures ran then game.every(5, () => ran.push("tick")) then game.after(100, () => ran.push("fuse")) then await room.until(() => ran.length) then room.server.removeGame(game.id) then ran.length captures ticks then await room.quiet() then game.broadcast("bang", {}) then await room.moment() then await room.settled() -> ticks > 0 && ran.length === ticks && waffles.heard.length === 0
- a loop or a delay that throws is that step lost, not the game
  - new _Companion({ Base: Subject }) captures room then room.game captures game then new Array() captures ran then game.every(5, () => { ran.push("tick"); throw new Error("a bug"); }) then game.after(1, () => { ran.push("fuse"); throw new Error("a bug"); }) then await room.until(() => ran.length > 3) then game.dispose() -> ran.includes("fuse") && ran.lastIndexOf("tick") > ran.indexOf("fuse") && room.failures.length === ran.length

## A game half made is no game

The base class registers a game before the game's own constructor has run. A constructor that throws would leave a broken game in the list, and saved.

- the first save waits for the whole constructor, so it has the game's own state in it
  - new _Companion({ Base: Subject, saves: {} }) captures room then await room.server.gamesLoaded then room.game captures game then await Bun.sleep(20) then await room.saved() captures saves -> saves[game.id].state.turns === 0
- a game whose constructor throws is neither listed nor saved
  - new _Companion({ Base: Subject, saves: {} }) captures room then await room.server.gamesLoaded then (() => { try { return room.another({ decks: 0 }); } catch (error) { return error.message; } })() captures refusal then await room.moment() then await room.saved() captures saves -> refusal === "Pick at least one deck" && Object.keys(room.server.games).length === 0 && Object.keys(saves).length === 0
- a save that can't be restored is skipped, and the others still load
  - new _Companion({ Base: Subject, saves: { bad: { id: "bad", players: 7 }, good: { id: "good", players: [] } } }) captures room then await room.server.gamesLoaded -> Object.keys(room.server.games).join() === "good"

## An old save is brought up to date before the game reads it

A save has a version, and a game has a step up from each version to the next. The steps run before the game's constructor sees the save, so only the steps know what a save used to look like.

- every step between the save's version and the game's runs, in order; a save with no version is version 1
  - new _Companion() captures room then (class extends Subject { static version = 3; static migrations = { 2: save => { save.count = save.taps; }, 3: save => { save.best = save.count; } }; constructor(options) { super(options); this.best = options.saveState.best; } }) captures Tapper then new Tapper({ saveState: { id: "a", taps: 5 } }) captures old then new Tapper({ saveState: { id: "b", version: 2, taps: 1, count: 8 } }) captures newer -> old.best === 5 && newer.best === 8 && old.toSaveState().version === 3
- what is rebuilt on load, or changes every tick, is named in `transient` and left out
  - new _Companion() captures room then (class extends Subject { static transient = ["flying"]; state = { count: 1, flying: [1, 2] }; }) captures Sand then new Sand({}) captures game -> JSON.stringify(game.savedState()) === JSON.stringify({ count: 1 }) && game.state.flying.length === 2
