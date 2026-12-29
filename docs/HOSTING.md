# Hosting a game

A game is one Bun process and a `data` folder. A small computer in the house is plenty.

```sh
bun run build
bun start
```

`PORT=8080 bun start` picks the port. Without it, a game goes back to the port it had last, kept in `data/port`, so its address stays the same.

To keep it running, use whatever your system runs services with, and stop it with SIGTERM or Ctrl+C: it writes what's unsaved on the way out.

## Who can get in

Anyone who can reach the port. There are no accounts and no password, so at home that's everyone on your Wi-Fi.

- They can see every listed game, join it, watch it, and make more.
- They can delete any game, unless you use `basicGameRoutes({ deleteOnlyEmpty: true })`, and then any with nobody in it.
- They can't play as someone else, which takes [the secret](LOBBY.md#seats) that player's browser holds.

A page from another site can't talk to your game through a visitor's browser: the server refuses requests from other origins, and ones addressed to a public name it doesn't know.

Before putting a game on the internet, put something in front of it that asks who's there.

## Under a public name

The server answers to its addresses, to `localhost`, and to names only a home network uses, like `games.local`. Give it any public name it's reached by, or it answers 421:

```js
new Server({ ...options, serve: { hosts: ['games.example.com'] } });
```

`serve` takes Bun's own server options as well, `tls` among them. A phone keeps its screen on during a game only over `https`.

## A new version

Build, then restart. Saves come back, through [migrations](SAVING.md#when-the-state-changes-shape) if the state changed shape. Pages left open move to the new build by themselves within about a minute, or as soon as they're looked at again, if they call `stayFresh()`, as a new game does.

## How it's doing

`GET /.well-known/web-game` answers with numbers for whatever watches your games:

```json
{
	"connections": 3,
	"games": 2,
	"players": 4,
	"uptime": 3600,
	"memory": 52428800,
	"metrics": [{ "label": "Rounds played", "value": 12 }],
	"rooms": [{ "id": "abc", "name": "Everyone", "players": 3, "watch": "#/watch/abc" }]
}
```

It never names players, and private games are counted but not listed. `metrics` is yours, from the server's `status: server => [{ label, value }]`. A game with no screen to watch it passes `watch: false`. `sampleStatus` and `isStatus` are exported for the tests of something that reads it.

`GET /.well-known/web-game-build` says which build of the page is being served.

A `webGame` entry in `package.json` tells a host that runs many games how to start this one:

```json
"webGame": { "title": "Moon Game", "entry": "server.js", "portVia": "env", "database": "data/games.json" }
```

## A copy to work on

To change a game while people play it, run a second copy of the same folder that keeps to itself:

```sh
GAME_DATA=/tmp/moon-data GAME_BUILD=/tmp/moon-build PORT=3001 bun run dev
```

`GAME_DATA` is where its saves and its [own files](SAVING.md#files-of-your-own) go, starting from a copy of the live ones. `GAME_BUILD` is where it builds its page, so the live one isn't swapped underneath people. `GAME_DATABASE` names the save file alone.
