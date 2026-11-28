# web-game-framework

A lightweight, batteries-included framework for building multiplayer web games with Bun and WebSockets. Provides everything needed for real-time multiplayer without the complexity.

![The lobby Hub from ui/GameRoom, as humanity uses it: a top bar with Create Game, and a row per game with Share, Info, Join and Watch and its player count](./docs/img/hub.png)

![The same Hub on a phone: the heading takes its own row and each game's buttons wrap under its name](./docs/img/hub-phone.png)

## Key Features

- **Bun-first runtime** - Optimized for Bun with minimal overhead and fast startup
- **WebSocket-based multiplayer** - Real-time communication out of the box
- **Opt-in modules** - Use `Server` alone, or add `Game`, `Database`, `EventRouter` and the lobby UI as you need them
- **Optional persistence** - Built-in save/load with JSON file database
- **Actions and views** - Players act through the socket as the player their page belongs to; each page is sent its own view of its game
- **Presence** - The server knows which players have a page open, and hears when the last one closes
- **Kits** - Input across keyboard, touch and pointer; sound and music; a stage that fills the screen; a join card a phone can scan
- **Development reloads** - Pages reload after each build, with `hotReload` from `@vanilla-bean/components/app`
- **Reference UI components** - Lobby components you copy and customize
- **Battle-tested** - Powers void-driller, sorcery-and-savagery, and humanity games

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [EventRouter](#eventrouter)
- [Core Architecture](#core-architecture)
- [Module Reference](#module-reference)
- [UI Components](#ui-components)
- [Examples](#examples)
- [Development](#development)
- [Contributing](#contributing)

## Installation

Install from npm:

```bash
bun add @fatlard1993/web-game-framework
```

Import in your application:

```js
// Core server modules
import { Server, Game, Database, basicGameRoutes } from '@fatlard1993/web-game-framework';
import { EventRouter } from '@fatlard1993/web-game-framework/core';

// Client modules
import socket, { onMessage } from '@fatlard1993/web-game-framework/client/socket';
import gameContext from '@fatlard1993/web-game-framework/client/gameContext';
import { createClientEventRouter } from '@fatlard1993/web-game-framework/client';

// Utilities
import { simpleId } from '@fatlard1993/web-game-framework/utils';
import '@fatlard1993/web-game-framework/utils/exit'; // exit handling for the server process
```

## Quick Start

### A whole game, from the scaffold

`scaffold/` is a small real-time game, catch the stars, written the way a game on the framework should be: its rules in one file shared by server and page, a `Game` with a loop, actions and versioned saves, a `Play` view that opens the game with `enterGame`, draws on a full-screen `Stage`, steers with `createInput` and plays `createSound`, a watch view, a join card, and a test. `new-game` copies it, named after its folder, with the dependencies filled in:

```bash
bun bin/new-game.js ~/Projects/moon-game   # from a checkout; `bun new-game` where the framework is installed
cd ~/Projects/moon-game && bun install && bun run dev
```

The folder has to be empty or missing. `--framework <spec>` and `--vbc <spec>` set the dependency specs (a project that pins the framework to a commit passes its own, so the game pins the same); `--name` the package name. `--title`, `--description` and `--color` are the game's face: its page title, web manifest (`client/manifest.json`) and the opening of its README, which are what a browser, a phone's home screen and [web-game-mother-hub](https://github.com/fatlard1993/web-game-mother-hub)'s card show of it. Without a color, one is made from the name, the same one every time. The copy has a `CLAUDE.md` saying where things are and where the libraries' docs live, so a Claude Code session in it starts oriented.

### Minimal Server (~3 lines)

The simplest possible multiplayer server with WebSocket support:

```js
import { Server } from '@fatlard1993/web-game-framework';

// WebSocket automatically available at ws://localhost:3000/ws
const server = new Server({ port: 3000 });
```

That's it! WebSocket connections are handled automatically.

### With Game Class

Add game state management and player tracking:

```js
import { Server, Game, refuse } from '@fatlard1993/web-game-framework';

class MyGame extends Game {
	constructor(options) {
		super(options);
		this.state = options.saveState?.state ?? { score: 0 };
	}

	// What a player can do: act('score', { by: 1 }) from their page runs this as that page's player, then every page
	// in the game is sent its view (viewFor). refuse('why') turns an action down; the page is told why.
	actions = {
		score(player, { by = 1 } = {}) {
			if (!Number.isInteger(by) || by < 1) refuse('Score a whole number');
			this.state.score += by;
		},
	};

	toSaveState() {
		return { ...super.toSaveState(), state: this.state };
	}
}

const server = new Server({
	port: 3000,
	Game: MyGame,
});
```

### The client side: enterGame and act

A Play view opens its game with `enterGame` and sends what the player does with `act`:

```js
import { act, enterGame } from '@fatlard1993/web-game-framework/client';

const { leave } = await enterGame(gameId, {
	onState: view => draw(view), // each view the server sends: on opening, and after every change
	notMember: () => (window.location.hash = '#/'),
});

scoreButton.onclick = () => act('score', { by: 1 }); // resolves to { ok } or { ok: false, error }
```

`enterGame` tells the server which game the page is on and as which player (with the secret joining kept in this browser), so the player shows as here; it gets the page's view at once and again whenever the game publishes, and says where it is again after a lost connection. `{ watch: true }` opens it to watch. A game overrides `viewFor(playerId)` to show each player only what they should see, and calls `publish()` after a change its loop makes (actions publish by themselves). `every(ms, tick)` is a game's loop, stopped when the game is removed; `onPresence(id, online)` hears a player's page open or close; `static version` with `migrations` brings old saves up to date, and `static transient` names state that's never saved.

### With Database Persistence

Add automatic save/load for game state:

```js
import { Server, Game, Database } from '@fatlard1993/web-game-framework';

class MyGame extends Game {
	constructor(options) {
		super(options);
		this.score = options.saveState?.score || 0;
	}

	toSaveState() {
		return {
			...super.toSaveState(),
			score: this.score,
		};
	}
}

const database = new Database({ filePath: './data/games.json' });

const server = new Server({
	port: 3000,
	Game: MyGame,
	database,
});
```

Games automatically save on every `broadcast()` and load on server start.

### Client-Side Connection

**Recommended: Use EventRouter** for clean, declarative event handling:

```js
import { createClientEventRouter } from '@fatlard1993/web-game-framework/client';

const router = createClientEventRouter({ gameId: 'abc123' });

router.on('scoreUpdated', data => {
	console.log('New score:', data.score);
});

// Cleanup when done
router.destroy();
```

<details>
<summary>Alternative: Manual WebSocket handling (for simple cases)</summary>

```js
import socket, { onMessage } from '@fatlard1993/web-game-framework/client/socket';

const cleanup = onMessage(data => {
	if (data.update === 'scoreUpdated') {
		console.log('New score:', data.score);
	}
});

cleanup();
```

</details>

## EventRouter

Event-based message routing - cleaner alternative to switch statements. The Game class includes `this.events` (an EventRouter instance) for declarative event handling.

**Server-side:**

```js
class MyGame extends Game {
	constructor(options) {
		super(options);

		this.events.on('player:move', data => {
			const player = this.players.get(data.playerId);
			player.position = data.position;
			this.broadcast('playerMoved', data);
		});
	}
}
```

**Client-side:**

```js
import { createClientEventRouter } from '@fatlard1993/web-game-framework/client';

const router = createClientEventRouter({ gameId });
router.on('playerMoved', data => updatePlayerUI(data));
```

**API:**

- `this.events.on(eventName, handler)` - Register handler
- `this.events.defineEvent(name, { validate, throttle, transform })` - Define event
- `this.events.use(middleware)` - Add middleware
- `router.destroy()` - Cleanup

See [EventRouter.js](./core/EventRouter.js) source for full API.

## Core Architecture

### Design Philosophy

1. **Minimal Core** - Works for simple games without any plugins
2. **Opt-in Extras** - Persistence, event routing and the lobby UI are separate pieces
3. **Zero Lock-in** - Easy to eject and customize any part
4. **Incremental Adoption** - Use only what you need

### Module Overview

| Module | Purpose | Key Features |
| --- | --- | --- |
| **[Server](./core/Server.js)** | WebSocket server with Bun | Client tracking, presence, actions, per-game views, saving on exit, health |
| **[Game](./core/Game.js)** | Base game state management | Player management, save/load, broadcasting hooks |
| **[EventRouter](./core/EventRouter.js)** | Event-based message routing | Validation, middleware, wildcards, throttling |
| **[Database](./core/Database.js)** | JSON file persistence | Collection-based CRUD, async init, auto-save |
| **[Players](./core/Players.js)** | Extended Map for player data | Convenience `update()` method |
| **[socket](./client/socket.js)** | Client WebSocket wrapper | Auto-reconnection, listener tracking |
| **[gameContext](./client/gameContext.js)** | Reactive game state container | Player management, `currentPlayer` access |
| **[utils](./utils/)** | Helper functions | ID generation, exit handling |
| **[UI components](./ui/README.md)** | Optional lobby UI (copy & customize) | Layout, GameRoom views (Hub, Join, Create) |

All modules work independently. Use `Server` alone for raw WebSocket handling, or combine for complete game framework.

## Module Reference

### Server

WebSocket server with Bun runtime optimizations.

```js
import { Server } from '@fatlard1993/web-game-framework';

const server = new Server({
	port: 3000,
	hostname: '0.0.0.0',
	router: server => request => {
		/* ... */
	},
	Game: MyGameClass, // Optional
	database: dbInstance, // Optional
	wsPath: '/ws', // Optional, the game socket's path
	logger: myLogger, // Optional: { info, warning, error, debug }, defaults to a console logger
	verbosity: 3, // 0-3, controls logging detail
	build: { entrypoints: ['client/index.html'] }, // Optional, buildClient's options for development's watch
	devConsole: (command, server) => {
		/* a line typed into the dev terminal that isn't b or stop */
	},
	status: server => [{ label: 'deepest dig', value: deepest(server) }], // Optional, the game's own numbers
	watch: '/spectate/:gameId', // Optional, the screen that watches a room if not paths.watch; false for none
});

await server.ready; // Listening (and in development, the client built); rejects "Port 3000 is already in use"

// Broadcast to all connected clients
server.socketBroadcast({ type: 'announcement', message: 'Hello!' });
```

The Server runs on `serve` from `@vanilla-bean/components/app`, so a game wires none of this itself:

- Refuses sockets and writes sent by another site's page (`sameOrigin`), before the app's router or the game socket hears them
- A router that throws gets an answer instead of a dropped request (`withErrors`): an error with a 4xx `status` answers `{ error: message }` with it, anything else a 500; a path the router leaves gets a 404
- In development (`NODE_ENV=development`), builds the client, rebuilds it when a file it was built from changes, and reloads the pages that loaded `@vanilla-bean/components/app/reloadOnBuild`
- In development, the terminal takes `b` (rebuild and reload) and `stop`; any other line goes to the `devConsole` option with the Server (`devConsole` from the kit)

**Status:** every game answers `GET /.well-known/web-game` with how it's doing, for whatever watches it ([web-game-mother-hub](https://github.com/fatlard1993/web-game-mother-hub) shows it on the game's card):

```json
{
	"connections": 3,
	"games": 2,
	"players": 5,
	"uptime": 5400,
	"memory": 52428800,
	"metrics": [{ "label": "deepest dig", "value": 42 }],
	"rooms": [{ "id": "hQzZv", "name": "Friday", "players": 3, "watch": "#/watch/hQzZv" }]
}
```

`connections` is the pages with the game socket open, `games` and `players` what's in `server.games`, `uptime` in seconds and `memory` (rss) in bytes. `metrics` is whatever the `status` option returns: a few numbers worth seeing at a glance, each `{ label, value }`. `rooms` is each game in `server.games`, its players counted, and `watch` the link to the screen that watches it: the `watch` option's path (`paths.watch` by default), or null with `watch: false` for a game without one. Players are counted, never named, since an exposed game answers this to anyone; the rooms are the ones `GET /games` already lists to anyone. A `status` that throws leaves `metrics` empty and logs a warning.

`server.port`, `server.url` and `server.hostname` come from the listening server: `port` is the one asked for until then, `url` and `hostname` are undefined. Saved games load once listening.

**Features:**

- WebSocket client connection tracking
- Broadcasting to all clients
- Health monitoring with periodic stats
- Optional database integration: a `Database` instance, or a file path that the Server opens with its own logger
- Optional Game class integration

**Logging:** a `logger` needs `info`, `warning`, `error` and `debug` (plain `console` has no `warning`). Without one, the Server logs through `consoleLogger({ verbosity })` (`core/consoleLogger.js`): errors always, info from verbosity 1, warnings from 2 and debug from 3. A `Database` the Server opens from a path shares that logger; one built without a logger gets its own, tagged `[DB-INFO]` and the like, at verbosity 2.

### Game

Base class for game state management with player tracking and save/load.

```js
import { Game } from '@fatlard1993/web-game-framework';

class MyGame extends Game {
	constructor(options) {
		super(options);
		this.customState = {};
	}

	// Customize client data
	toClient() {
		return {
			...super.toClient(),
			customState: this.customState,
		};
	}

	// Customize save data
	toSaveState() {
		return {
			...super.toSaveState(),
			customState: this.customState,
		};
	}

	// Lifecycle hooks
	onPlayerAdded(player) {
		console.log('Player joined:', player.name);
	}

	onPlayerRemoved(playerId) {
		console.log('Player left:', playerId);
	}

	// Validation hook
	validateBroadcastData(key, data) {
		return typeof data === 'object';
	}

	// Augmentation hook
	augmentBroadcastData(key, data) {
		return { ...data, timestamp: Date.now() };
	}
}
```

**Built-in Features:**

- Player management (add, remove, update)
- Broadcasting with validation hooks
- Auto-debounced save (5 second delay)
- Extensible via lifecycle hooks

### Database

JSON file-based persistence with collection CRUD operations.

```js
import { Database } from '@fatlard1993/web-game-framework';

const db = new Database({
	filePath: './data/games.json',
	logger: myLogger, // Optional: { info, warning, error, debug }, defaults to a console logger tagged DB-
	onReady: db => {
		console.log('Database ready!');
	},
});

// CRUD operations
db.collections.games.create({ id: 'abc', name: 'Game 1' });
const game = db.collections.games.read({ id: 'abc' });
db.collections.games.update({ id: 'abc', update: { name: 'Updated Game' } });
db.collections.games.delete({ id: 'abc' });
db.collections.games.set({ id: 'abc', data: { id: 'abc', name: 'Replaced' } });

// Read all records
const allGames = db.collections.games.read();
```

### Client Modules

#### Socket

WebSocket wrapper with automatic reconnection and listener management, built on `connectSocket` from `@vanilla-bean/components/utils`. It connects to `/ws` when imported.

```js
import socket, { onMessage } from '@fatlard1993/web-game-framework/client/socket';

// Add message listener
const cleanup = onMessage(data => {
	console.log('Received:', data);
});

// Send messages
socket.send(JSON.stringify({ type: 'action', data: 'value' }));

// Check connection state
if (socket.readyState === socket.OPEN) {
	// Send data
}

// Cleanup listener
cleanup();
```

**Features:**

- Reconnects for as long as the page is open, backing off to every 10 seconds, and at once when the page comes back into view or the network returns
- One notice when the connection is lost and one when it's restored (requires `Notify` from `@vanilla-bean/components`)
- No page reload of its own: import `@vanilla-bean/components/app/reloadOnBuild` in the client for that
- Listeners, from `onMessage` or `socket.addEventListener`, carry over to each new connection

#### Game Context

An `Oxject` from `@vanilla-bean/components` (imported in `client/gameContext.js` as `Context`) holding `gameId` and `playerId`, with `players` as a `Players` map that knows the current player.

```js
import gameContext from '@fatlard1993/web-game-framework/client/gameContext';

gameContext.gameId = 'abc123';
gameContext.playerId = 'player1';

// Access the current player
console.log(gameContext.players.currentPlayer);

// Subscribe to changes
gameContext.subscribe({
	key: 'playerId',
	callback: playerId => console.log('Player changed:', playerId),
});
```

### Utilities

#### ID Generation

```js
import { simpleId } from '@fatlard1993/web-game-framework/utils';

const id = simpleId(); // "aB3xY" (5-char alphanumeric)
```

#### Exit Handling

Importing `utils/exit` runs `handleExit()` from `@vanilla-bean/components/app`: Ctrl+C exits 130, SIGTERM exits 0, an uncaught exception exits 99 and an unhandled rejection exits 1.

```js
// First line of your server entry point
import '@fatlard1993/web-game-framework/utils/exit';
```

## UI Components

Reference implementation of lobby UI components. **Not meant for direct use** - copy and customize for your game.

### Philosophy

Rather than being a universal UI kit, these components serve as **templates** you should copy and customize. Every game's UI needs differ, so the framework provides starting points instead of rigid components.

### What's Included

**Layout Components:**

- [View.js](./ui/layout/View.js) - Base view with toolbar + body
- [Toolbar.js](./ui/layout/Toolbar.js) - Top navigation bar
- [Body.js](./ui/layout/Body.js) - Content area; set `Body.backgroundImage` at startup for a parallax background behind every view

**GameRoom Components:**

- [Hub.js](./ui/GameRoom/Hub.js) - Game list/lobby: the library's `Toolbar` bar, a `Card` row per game, and an `EmptyState` when there are none
- [Join.js](./ui/GameRoom/Join.js) - Join existing game
- [Create.js](./ui/GameRoom/Create.js) - Create new game
- [ExitDialog.js](./ui/GameRoom/ExitDialog.js) - Leaving a game: a "remove me" checkbox, ticked, then the hub; see [ui/README.md](./ui/README.md#customization-points)
- [GameList.js](./ui/GameRoom/GameList.js), [GameInfoPopover.js](./ui/GameRoom/GameInfoPopover.js), [GameInfoDialog.js](./ui/GameRoom/GameInfoDialog.js) - The Hub's list and its game info

**Other:**

- [QRCode.js](./ui/QRCode.js) - QR code for a join link

### Usage Patterns

#### Option 1: Copy & Customize (Recommended)

```bash
# Copy components as templates into your game
cp -r node_modules/@fatlard1993/web-game-framework/ui my-game/client/ui

# Customize styles, functionality, and structure for your needs
```

#### Option 2: Import Directly (Simple games only)

```js
import { Hub, Join, Create } from '@fatlard1993/web-game-framework/ui/GameRoom';

// Use directly (requires @vanilla-bean/components and matching API structure)
```

**Direct import assumptions:**

- `@vanilla-bean/components` installed
- API routes match expected structure (`/games`, `/games/:id`, etc.)
- Hash-based routing (`#/hub`, `#/join/:id`, etc.)

### Required API Structure

If using components directly, your server needs these routes. `basicGameRoutes()` provides them:

```
GET    /games                       # List all games
GET    /games/:id                   # Get game details
POST   /games                       # Create new game
POST   /games/:id/join              # Join game
POST   /games/:gameId/:playerId/exit # Leave game
DELETE /games/:id                   # Delete game
```

### When NOT to Use UI Components

- Your game doesn't need a lobby
- You're using a different UI framework (React, Vue, etc.)
- You want significantly different UX
- You're building a single-player game

In these cases, use the core framework (Server, Game, socket) and build your own UI from scratch.

**[Full UI Components Documentation →](./ui/README.md)**

## Examples

### Clicker Game

A multiplayer clicking competition: a `Game` subclass, `Database` persistence, REST routes and the socket.

```bash
cd examples/clicker-game
bun server.js
```

**[View clicker example →](./examples/clicker-game/README.md)**

### The scaffold

`scaffold/` is the smaller, complete game that `new-game` copies (see [Quick Start](#quick-start)): the same loop as the clicker, in a few files, on the framework's lobby UI.

For the lobby UI in use, see [humanity](https://github.com/fatlard1993/humanity), [void-driller](https://github.com/fatlard1993/void-driller) and [sorcery-and-savagery](https://github.com/fatlard1993/sorcery-and-savagery).

## Development

### Local Development

```bash
# Clone and install
git clone https://github.com/fatlard1993/web-game-framework
cd web-game-framework
bun install

# Run examples
cd examples/clicker-game
bun server.js

# Development (with your game)
bun --watch server.js   # Restart on changes
```

### Project Structure

```
@fatlard1993/web-game-framework/
├── core/                # Server, Game, Database, Players
│   ├── Server.js        # WebSocket server with Bun
│   ├── Game.js          # Base game state management
│   ├── EventRouter.js   # Event-based message routing
│   ├── Database.js      # JSON file persistence
│   ├── Players.js       # Extended Map for players
│   ├── consoleLogger.js # Default logger
│   ├── router/          # basicGameRoutes
│   └── index.js         # Core exports
├── client/              # Client-side modules
│   ├── socket.js        # WebSocket with auto-reconnect
│   ├── gameContext.js   # Reactive game state
│   ├── eventRouter.js   # createClientEventRouter
│   ├── api.js           # REST API helpers
│   └── index.js         # Client exports
├── ui/                  # Reference UI components
│   ├── layout/          # View, Toolbar, Body
│   ├── GameRoom/        # Hub, Join, Create, GameList, game info, ExitDialog
│   └── QRCode.js        # Join link QR code
├── utils/               # Helper utilities
│   ├── identifiers.js   # ID generation
│   ├── exit.js          # Exit handling (from the library)
│   └── index.js         # Utils exports
├── examples/            # Example implementations
│   └── clicker-game/    # Clicker game example
└── docs/                # Documentation
    ├── GETTING_STARTED.md # Step-by-step tutorial
    └── img/             # README screenshots
```

### Running Tests

```bash
# Run test suite
bun test

# Watch mode
bun run test:watch
```

## Migration Guides

### From byod-web-game

1. Install package:
   ```bash
   bun add @fatlard1993/web-game-framework
   ```
2. Replace imports:

   ```js
   // Before
   import Game from '../byod-web-game/server/Game';
   import Server from '../byod-web-game/server/Server';

   // After
   import { Game, Server } from '@fatlard1993/web-game-framework';
   ```

3. Update Database imports if using persistence
4. Copy UI components if needed (don't import directly)

## Roadmap

**Phase 1 (✅ Complete):**

- Core Server, Game, Database
- Client socket with reconnection
- Utils (ID, validation)
- UI reference components
- Documentation

**Phase 2 (✅ EventRouter Complete):**

- ✅ EventRouter system - Event-based message routing
- ✅ Middleware support - Validation, logging, throttling
- ✅ All three games migrated (87 events total)
- ✅ Test suite (63 tests passing)
- 🚧 Plugin system architecture (in progress)
- 🚧 Built-in plugins: gameLoop, persistence, validation, spatialGrid

**Phase 3 (Future):**

- Advanced documentation
- More examples and tutorials
- Performance benchmarks
- Community plugins

## Browser Compatibility

**Server-side (Bun):**

- Bun 1.0.0+
- Node.js support not guaranteed (Bun-specific APIs used)

**Client-side (Browsers):**

- The last 2 versions of Chrome, Edge, Firefox and Safari (the `browserslist` in package.json)

No polyfills provided. Use transpilation for legacy browser support if needed.

## Contributing

1. **Fork and clone** the repository
2. **Create feature branch** from `main`
3. **Follow existing patterns** - Check similar modules for code style
4. **Add JSDoc comments** - Document all public APIs
5. **Update documentation** - Include README updates and examples
6. **Test thoroughly** - Run `bun test` and the examples; the pre-push hook runs the lint, the tests and a formatting check

## Status

🚧 **Alpha v0.1.0** - Core extraction complete. API may change. Battle-tested in production games.

## License

MIT License (see `license` in package.json).

---

**[Getting Started Guide](./docs/GETTING_STARTED.md)** • **[Examples](./examples/)**
