# UI Components (Optional)

The lobby and the pieces of a game's screens, imported and given options. They depend on:

- `@vanilla-bean/components` for UI primitives
- Client-side routing (hash-based)
- Specific API structure

## The lobby's logic, apart from its drawing

The list of games, its live updates, this browser's seat in each and a load that failed are `watchGames` from `@vanilla-bean/web-game-framework/client`, and joining is `joinAndPlay`: a game whose lobby is a shape of its own builds it on those rather than copying these views. `GameTiles` and `Hub` are two drawings of it.

## What's Included

### Layout Components

- [View.js](layout/View.js) - Base view with toolbar + body
- [Toolbar.js](layout/Toolbar.js) - Top navigation bar
- [Body.js](layout/Body.js) - Content area; set `Body.backgroundImage` at startup for a parallax background behind every view

### Watch Screen

- [QRCode.js](QRCode.js) - A canvas drawing a QR code of `src`, for a watch screen's join link

### GameRoom Components

- [GameTiles.js](GameRoom/GameTiles.js) - The games as tiles, picture first: play or join with no form, watch, a bin pressed twice, and `tile(game)` for a game's own content
- [Hub.js](GameRoom/Hub.js) - Game list/lobby; `tiles: true` draws GameTiles
- [Join.js](GameRoom/Join.js) - Join existing game; `quick: true` joins with no form
- [Create.js](GameRoom/Create.js) - Create new game
- [ExitDialog.js](GameRoom/ExitDialog.js) - Leaving a game, for a play view's toolbar; `beforeExit` can keep the player in, `endLabel` adds ending it for everyone

## Usage Patterns

```js
import { Hub, Join, Create, GameTiles } from '@vanilla-bean/web-game-framework/ui/GameRoom';
```

They assume you have:

- `@vanilla-bean/components` installed
- API routes matching the expected structure
- Hash-based routing (#/hub, #/join/:id, etc.)

## Required API Structure

If using these components directly, your server needs these routes:

```
GET  /games           # List all games
GET  /games/:id       # Get game details
POST /games           # Create new game
POST /games/:id/join  # Join game
POST /games/:gameId/:playerId/exit  # Exit game (ExitDialog)
DELETE /games/:id     # Delete game (GameTiles' bin, ExitDialog's endLabel)
```

## Customization Points

Every screen's path is in one map, `paths` from `@vanilla-bean/web-game-framework/client` (`start`, `hub`, `create`, `join`, `play`, `watch`), with `href(path, params)` to fill one in: a game's router keys its views by these, and the lobby's links build from them. A game whose paths differ gives Hub, Join, Create and GameInfoDialog the ones that differ as their `paths` option (`paths: { hub: '/lobby' }`).

Each component accepts options for customization:

**Hub.js**:

- `containerComponent` - Custom wrapper for game list
- `noGamesText` - Message when no games exist
- `buttons` - Customize button labels
- `watch` - `false` leaves out each game's Watch link, for a game with no watch screen
- `paths` - The paths that differ from the framework's; `toolbar.createHref` still sets the create link alone

**Join.js**:

- `formInputs` - Form field configuration
- `containerComponent` - Custom wrapper
- `playUrl` - Where to redirect after joining; the play path by default
- `backHref` - Where Back goes, and a game that's gone; the hub by default (`toolbar.backHref` too)
- `paths` - The paths that differ from the framework's

**Create.js**:

- `formInputs` - Form field configuration
- `containerComponent` - Custom wrapper
- `paths` - The paths that differ from the framework's: Back, and the new game's join

**ExitDialog.js** (a `Dialog`; `header` defaults to "Exit this game?"):

- `gameId`, `playerId` - Whose exit to send (`POST /games/:gameId/:playerId/exit`); without both, read from `gameContext`
- `label` - The "Remove me from the game" checkbox, ticked to start
- `confirmLabel` - The confirming button, after Cancel; defaults to "Exit"
- `onExit` - Called after the removal and before leaving, maybe async (stop the music)
- `hubUrl` - Where the player goes; defaults to the hub's path

A removal that fails shows the server's reason in a Notify, and the player still leaves.

```js
new Button({
	content: 'Exit',
	onPointerPress: () => new ExitDialog({ gameId, playerId }),
});
```

## When NOT to Use These

- Your game doesn't need a lobby
- You're using a different UI framework (React, Vue, etc.)
- You want significantly different UX
- You're building a single-player game

In these cases, use the core framework (Server, Game, socket) and build your own UI from scratch.
