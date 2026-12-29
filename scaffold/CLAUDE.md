# {{name}}

A web game on `@vanilla-bean/web-game-framework` and `@vanilla-bean/components`. One Bun server (`server.js`) serves the page and holds every game's state; each player's page draws that state and sends what its player does. Anyone with the address can open the lobby, make a game, and join one from their phone.

## Running it

- `bun run dev`: the server at http://localhost:3000 (or `PORT`), rebuilding the page and reloading open browsers as files change.
- `bun run build` then `bun start`: production.
- `bun test`

## Where things are

- `rules.js`: what the game is (the field, speeds, how a tick moves things on), shared by the server, which runs it, and the page, which draws it. Rules live here, never twice.
- `Game.js`: one running game, on the server. `state` is what's true; `actions` are what a player can do (each runs as the player whose page sent it, and `refuse('why')` turns one down); `every(ms, ...)` is its loop, stopped when the game is deleted; `viewFor(playerId)` is what each page is sent, and `publish()` sends it (by itself after every action); `onPresence` hears a player's page open or close. `static version` and `migrations` keep old saves loading, `static transient` names state that's never saved.
- `Game.test.js`: the rules and actions tested without a browser (`bun test`). A new rule gets a test here.
- `server.js`: the `Server`, a few lines: the games' routes, the save file, the built page, and its port.
- `client/index.js`: the page's routes: this game's `Start`, `Play` and watch views, and the framework's lobby at `#/hub`, keyed by the framework's `paths` map and exported as `views`. A way to a screen is built from the same map, `href(paths.play, { gameId })`, never a hash written out.
- `client/Start.js`: the first screen. Pick an animal and press play; everyone joins the one game on this server, made the first time someone plays.
- `client/Play.js`: what a player sees and does: `enterGame` opens the game and hands each view the server sends to `draw`; the `Stage` is the play area, filling the screen; `createInput` turns keys, a finger or the mouse into `act('steer', ...)`; `createSound` plays the game's sounds; the ➕👫 button shows a `JoinCard` a phone can scan.

## The libraries

How a game on the framework is written, its kits and what makes a game feel good, kept as current as the framework itself:

@node_modules/@vanilla-bean/web-game-framework/GAME_RULES.md

Read the docs before building anything the framework or the component library might already do: `node_modules/@vanilla-bean/web-game-framework/README.md`, whose Learn more names a page in its `docs/` for each part of a game; `node_modules/@vanilla-bean/components/README.md`, where every component's folder holds a `<Name>.lld.md` stating what it does and why, and `app/README.md` for the server helpers.

## This game's own

Notes that are this game's alone go here: what it's like, the look it has, and anything a later sitting needs to know. "Where things are" above says what each file does now: when a file's job changes, its line changes with it.
