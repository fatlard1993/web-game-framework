# Streaming changes

Sending each page its whole view after every change is simple, and right for most games. When the world is too big to send many times a second, such as a map with thousands of tiles, send what changed instead.

`broadcast(key, data)` sends one change to every page on the game:

```js
export default class Mine extends Game {
	static events = ['dug', 'moved'];

	actions = {
		dig(player, { x, y } = {}) {
			this.world.dig(x, y);
			this.broadcast('dug', { x, y, by: player.id });
		},
	};

	// The whole world once, as a page opens or comes back; after that, only what's small
	viewFor(playerId, { first }) {
		return { ...(first && { world: this.world.toJSON() }), score: this.scores[playerId] };
	}
}
```

The page keeps its own copy of the world and changes it as it's told:

```js
import { createClientEventRouter, enterGame } from '@vanilla-bean/web-game-framework/client';

const router = createClientEventRouter({ gameId, events: ['dug', 'moved'] });

router.on('dug', ({ x, y }) => world.dig(x, y));

await enterGame(gameId, {
	onState: view => {
		if (view.world) world.load(view.world);
		drawScore(view.score);
	},
});
```

A page that lost its connection missed what was sent meanwhile. It gets a `first` view when it's back, which is why the whole world goes there: load it over whatever the page had.

## What to know

- Every page on the game gets the same broadcast. What only one player may see goes in their view.
- Pages that aren't on any game, such as the lobby, are sent broadcasts too. A router made with a `gameId` ignores other games'.
- `id`, `gameId` and `update` are on every message. `data` with an `id` of its own replaces the game's, so read `gameId`.
- An action still publishes every page's view after it, so keep the ordinary view small.
- `router.on('player:*', ...)` hears every event whose name starts that way, and `router.destroy()` stops listening.

## Catching a typo

An event with a misspelled name does nothing, quietly. Declare the names as `static events` on the game and as `events` on the router. In development the browser's console then says when an event arrives that nothing handles, and the server, at `verbosity: 2` or more, when the game broadcasts one it didn't declare. For a test, `router.unhandled()` lists the declared events with no handler.

[examples/clicker-game](https://github.com/fatlard1993/web-game-framework/tree/main/examples/clicker-game) is a small game written with broadcasts alone.
