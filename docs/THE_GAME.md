# The game, on the server

A game is a class that extends `Game`. The server makes one of it for each game people start, and that object is the only place the truth is kept.

```js
import { Game, refuse } from '@vanilla-bean/web-game-framework';

export default class HighCard extends Game {
	constructor(options) {
		super(options);
		this.state = options.saveState?.state ?? { hands: {}, table: [] };
	}

	actions = {
		play(player, { card } = {}) {
			const hand = this.state.hands[player.id] ?? [];

			if (!hand.includes(card)) refuse("You don't have that card");
			this.state.hands[player.id] = hand.filter(held => held !== card);
			this.state.table.push({ who: player.id, card });
		},
	};

	onPlayerAdded(player) {
		this.state.hands[player.id] = deal();
		this.publish();
	}

	viewFor(playerId) {
		return {
			table: this.state.table,
			hand: this.state.hands[playerId] ?? [],
			players: this.toClient().players,
		};
	}

	toSaveState() {
		return { ...super.toSaveState(), state: this.savedState() };
	}
}
```

## What a player can do

Each entry in `actions` is something a page can ask for with `act('play', { card })`. It gets the player whose page asked, and whatever came with it.

- The player is always the page's own. A message can't claim to be from somebody else.
- What came with it can be anything, so check it before you use it. Give it a default (`= {}`) so an empty one doesn't throw.
- `refuse('why')` stops the action, and the page is told why.
- What the action returns goes back to the page that asked, as `result`.
- After an action, every page on the game is sent its view.

An error you didn't expect is logged on the server, and the page hears only "Something went wrong".

`refuse` stops an action where it is, so make your checks before your changes.

## What each page sees

`viewFor(playerId)` returns what one player's page is sent. Without one of your own, everybody is sent everything, so a game with anything to hide needs it: the other players' hands, the word being drawn, what's under the fog. A page that only watches asks with `null`.

`viewFor(playerId, { first })` also says whether this is the first view a page gets, as it opens or comes back after a lost connection. That is the place for something big that rarely changes, like a map.

The view is sent as JSON, with `update`, `id` and `gameId` beside your own keys. A `Map` or a `Set` in it arrives empty.

Call `publish()` when something changes outside an action: a tick, a timer, someone arriving.

## Time

```js
this.every(50, () => this.tick()); // for as long as the game exists
this.after(30_000, () => this.endTurn()); // once
```

Both stop when the game is deleted, and an error in one is logged rather than taking the server down. Both return a timer, for `clearInterval` or `clearTimeout` to stop sooner.

They aren't saved. After a restart the constructor runs again, so keep when a turn ends in `state` and set the timer from it there.

## Who's here

A player keeps their seat when they close the page, and their score with it. What changes is whether they're here.

|                 |                                                              |
| --------------- | ------------------------------------------------------------ |
| `this.players`  | Everyone with a seat, a `Map` by id                          |
| `this.people()` | The people here now, computer players left out               |
| `this.watchers` | How many pages are [watching without playing](TV.md)         |
| `online`        | On each player in `toClient().players`: whether they're here |

And what you can hear, by writing the method:

|                                                |                                                              |
| ---------------------------------------------- | ------------------------------------------------------------ |
| `onPlayerAdded(player)`, `onPlayerRemoved(id)` | A seat taken, or given up                                    |
| `onPlayerRejoined(player)`                     | Someone joining again as who they were                       |
| `onPresence(id, online)`                       | A player leaving, or coming back. Joining is `onPlayerAdded` |
| `onWatchers(count)`                            | A TV coming or going                                         |
| `onDispose()`                                  | The game being deleted                                       |

A player counts as gone five seconds after their last page closes, so a reload doesn't show. `Server.LEFT_AFTER_MS` sets how long. Someone who goes back to the lobby without closing the page still counts as here until they open another game.

`createPlayer({ id, name })` returns what a new player starts with, such as a color or a team, merged into them.

## Computer players

```js
this.addPlayer('Robo', { bot: true });
```

A bot is a player that's always here and isn't counted by `people()`. Deciding its moves is up to the game, usually in the tick: `this.act(bot.id, 'play', { card })` runs an action as it, with the same checks a person gets.

## The server

```js
import { Server, basicGameRoutes } from '@vanilla-bean/web-game-framework';
import HighCard from './HighCard.js';

const routes = basicGameRoutes();

new Server({
	port: 'auto',
	Game: HighCard,
	database: './data/games.json',
	router: server => request => routes(request, server),
	static: true,
});
```

- `port: 'auto'` is `PORT` when it's set, else the port this game had last, else 3000, else any free one.
- `database` is where [games are saved](SAVING.md). Without it they're gone when the server stops.
- `router` answers your own requests. Return nothing for one that isn't yours.
- `static: true` serves the built page from `client/build` for whatever the router leaves.
- `verbosity` is how much the server says: 0 for errors alone, 1 adds what happens, 2 adds warnings, 3 adds every message. The warnings meant for you while you build a game are at 2.

`basicGameRoutes()` is what the lobby and the page's kits talk to:

| Request | What it does |
| --- | --- |
| `GET /games` | Lists the games, leaving out private ones unless `?include=` names them |
| `GET /games/:id` | One game |
| `POST /games` | Makes one. The body becomes the game's `options`, `name` among them |
| `POST /games/:id/join` | Takes a seat, or takes one's own back |
| `POST /games/:gameId/:playerId/exit` | Gives a seat up |
| `DELETE /games/:id` | Deletes one, for anyone who asks, or only when nobody is in it with `basicGameRoutes({ deleteOnlyEmpty: true })` |

The first two send what `toClient()` returns, which is by default the name, the options and the players, and none of `state`. Whatever you add to it, everyone can read.

## The dev console

While `bun run dev` runs, its terminal takes commands: `games` lists them, `inspect <id>` prints one as it would be saved, `stats` says how the server is doing, `b` rebuilds the page and `stop` ends it. Pass `devConsole: (line, server) => ...` to have your own, and fall back to `server.defaultCommand(line)` for these.
