# Saving games

Give the server a file and its games survive a restart:

```js
new Server({ Game: MyGame, database: './data/games.json' });
```

The folder is made if it isn't there. It's one JSON file you can open and read.

## What's saved

`toSaveState()` returns it. The base class saves the name, the options, the players and their secrets, and your state is yours to add, and to read back:

```js
constructor(options) {
	super(options);
	this.state = options.saveState?.state ?? { round: 1, board: [] };
}

toSaveState() {
	return { ...super.toSaveState(), state: this.savedState() };
}
```

`savedState()` is `this.state` without the keys you name as `transient`: what's rebuilt on load, or changes so often it isn't worth writing.

```js
static transient = ['headings', 'sparks'];
```

It's JSON, so keep state to plain objects, arrays, strings, numbers and booleans. A `Map` or a `Set` comes back as an empty object. In development, with the server's `verbosity` at 2 or more, the first save that wouldn't come back as it went is said, with where.

## When

Within two seconds of a change (`Game.SAVE_WITHIN_MS`), however busy the game is, and at once when the server stops, whether you stopped it or it crashed. A change here is an action, a `publish()` or a `broadcast()`. For anything else, call `this.save()`.

A machine that loses power loses at most what happened since the last write.

## When the state changes shape

Someone has a game from last week, and your new code expects something it doesn't have. Number the shape, and say how to get from each one to the next:

```js
static version = 3;
static migrations = {
	2: save => {
		save.state.stars ??= [];
	},
	3: save => {
		save.state.rounds = save.state.round;
		delete save.state.round;
	},
};
```

Each runs once, in order, on a save older than it, before your constructor sees it. A save with no version is version 1.

A save that still can't be read is skipped, and the rest load. The skip is a warning, so it's said at `verbosity: 2`.

## Files of your own

For something that outlives any one game, like a hall of fame, keep a file beside the saves:

```js
import { Database, dataPath } from '@vanilla-bean/web-game-framework';

const hall = new Database({ filePath: dataPath('hall.json') });

hall.onReady(async () => {
	await hall.addCollection('champions');
	hall.collections.champions.create({ id: 'biscuit', wins: 3 });
});
```

A collection has `create`, `read`, `update`, `set` and `delete`, and writes the file as it changes.

`dataPath` is `data/hall.json`, or a place apart for [a copy you're working on](HOSTING.md#a-copy-to-work-on), so the two don't write over each other.
