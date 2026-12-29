# Building a game on web-game-framework

How a game on this framework is written, shipped with the framework so it is as current as the code a game runs: a game's own `CLAUDE.md` imports it and keeps only what is the game's own.

## How a game is written

- The truth of a game lives in its `Game` on the server. A page never changes what it shows on its own: it calls `act(name, data)` and draws the view that comes back, so every player sees the same thing. Never trust a player id a page sends; an action already knows its player.
- A new thing a player can do is a new entry in `actions`, new state in `state`, and the view drawing it. A rule both sides need goes in `rules.js`, never twice.
- Views and controls are `@vanilla-bean/components`, styled with `styled()` and the theme's tokens (`colors`, `space`, `radius`, `media`), not stylesheets or hex colors in the code.
- One file per view, each small. A component's own lifecycle names are the library's: never give a view a method called `render`, and read a component's `.lld.md` before naming fields on it.
- A change that can be seen is checked by looking.

## The kits: build on them rather than writing your own

Server (`@vanilla-bean/web-game-framework`):

- `Game`: `state`, `actions` (each runs as the page's player; `refuse('why')` turns one down), `viewFor(playerId, { first })` for what each page is sent (`first` is the view a page gets as it opens or comes back after a lost connection: put a whole map there), `publish()` (by itself after every action).
- Time: `every(ms, tick)` for a loop and `after(ms, then)` for a fuse or a respawn, both stopped when the game is deleted. A deleted game broadcasts nothing.
- Who's here: `onPresence(id, online)` hears a page open or close; `people()` is who's here; `addPlayer(name, { bot: true })` is a computer player, always here; `watchers` (in every view) counts the pages watching, and `onWatchers(count)` hears it change.
- Saves: `static version` and `migrations` keep old saves loading, `static transient` names state never saved, and `dataPath('file.json')` is where a file of the game's own goes.
- `static events` lists what the game broadcasts; in development, with the server's `verbosity` at 2, another is said.
- `createTable({ apply })` with `Server({ table: true })` is one shared table anyone's page changes, with no seats (a scoreboard, a library, a tool).

Page (`@vanilla-bean/web-game-framework/client`):

- `enterGame(gameId, { onState, owner })` opens a game as this browser's seat (or `watch: true`); a gone game says so and goes home by itself.
- `joinAndPlay(gameId, { name, body })` joins and goes to play; `watchGames(onChange)` is the lobby's list, live; `randomName()` names a player who didn't type one; `seatOf`, `forgetSeat` and `lastName` are this browser's seats and name.
- `act(name, data)` sends an action.
- `createInput()` is the keyboard, on-screen buttons and the pointer over the play area; `isTouch()` says which device; `inputBlocked()` is what a game drawn by another engine asks before acting on a key or press.
- `createSound({ effects, music, channels })`: effects that overlap, loop (`loop`) or are made by a function, music that crossfades or cuts, a sound that arrives as the game is played (`playUrl`, which says how long it plays), volumes kept and `hush` for now.
- `stayFresh({ isBusy })` keeps a page left open on the server's newest build; `stayAwake()` keeps a phone's screen on; `nudge({ color })` buzzes it for a player's own moment.
- `watchAll(ids)` and `followGame(pick)` are a TV watching several games, or the one it picks.

UI (`@vanilla-bean/web-game-framework/ui`): `Stage` (the play area, filling the screen), `JoinCard` (a QR code a phone can scan), `SoundToggle`, `ExitDialog`, `GameTiles` (games as tiles, joining with no form), and the lobby views `Hub`, `Join`, `Create`.

From `@vanilla-bean/components`: `fitToKeyboard()`, `vibrate()`, `readStorage()` and `writeStorage()` in `/utils`; `theme.media.sideways` and `short` for a phone on its side; `theme.colors.white` and `black` (the page's text and ground) for a light page; `Button`'s `confirm` for a press that can't be taken back.

## What makes it feel good

What players asked for over and over in the first games built this way, so start there:

- The game takes the whole screen: the play area grows to fill everything below the top bar (the `Stage` does). The score and the buttons that aren't part of playing live in the bar; the tools a player plays with sit beside the play area.
- It fits every phone: held up, on its side, and as small as 360 by 640, and the keyboard never covers the field being typed in (`fitToKeyboard()`).
- A press or drag that starts just outside the play area still counts, held to its edge (`input.pointer(stage.elem)`).
- On a computer the keyboard plays it (arrow keys and WASD to move, space for the main action) and the mouse aims; on-screen touch controls show only on touch devices (`isTouch()`).
- Everything that acts on the game is seen acting: wind blows visibly, a timer drains. A force a player can't see is a rule they can't learn.
- A player whose page closed is gone from the table until they're back (`online` is false on them).
- Saved games outlive changes to the game: when `state` changes shape, a game saved the old way still loads.
- A game that's set up before it starts waits in a setup phase anyone there can start; one that fills by itself starts when enough are here.
- A TV and phones: when a page watches (`watchers` above 0), a phone can turn into a remote, and the show's sound plays on the TV alone (`sound.hush`).
- The README says what the game is and how to play it, its rules as they are now.

## Who plays it

Anyone, including people who don't read: controls are big pictures, with a word where it helps, big enough for a thumb, and the game explains itself by being played. A game whose idea is words (the rhymes, the guess) takes words where the idea needs them, the way the game it's like does. The game has a look of its own, set on the theme's colors and fonts before anything is drawn, so the library's dialogs and bars take it too.

Often one person tries it first, alone. Alone, it says what it's waiting for and offers what they can do meanwhile: invite someone (`JoinCard`), or play or practice alone where the game allows it.
