# UI options

Every view of the lobby and piece of a screen, with the options each takes. [Getting players in](../docs/LOBBY.md) and [The page](../docs/THE_PAGE.md) show them at work.

```js
import { GameTiles, Hub, JoinCard, Stage } from '@vanilla-bean/web-game-framework/ui';
```

They are drawn with [@vanilla-bean/components](https://github.com/fatlard1993/vanilla-bean-components) and take its theme. The lobby's views expect the server to have [`basicGameRoutes`](../docs/THE_GAME.md#the-server), and the page to have a router on the address's hash (`#/hub`).

All of it is optional. The logic is apart from the drawing, in `watchGames`, `joinAndPlay` and the rest of the client, so a lobby of a different shape is built on those rather than by copying these.

## The lobby

`paths` on any of these names the addresses that differ from the framework's (`start`, `hub`, `create`, `join`, `play`, `watch`): `paths: { hub: '/lobby' }`.

### Hub

The list of games, with a bar to make one.

| Option | What it does |
| --- | --- |
| `tiles` | `true` draws [GameTiles](#gametiles) instead of a list; an object is their options |
| `watch` | `false` leaves out Watch, for a game with no watch screen |
| `noGamesMessage` | What an empty list says |
| `buttons` | The buttons' words: `{ linkText, infoText, joinText, watchText }` |
| `toolbar` | `{ heading, left, createText, createHref }` |
| `popoverOptions` | Options for what Show info opens, such as `infoRows: game => [...]` |
| `containerComponent` | A component of your own around the list, given `gamesFoundText` (or `gamesFoundTextFn(count)`), and `noGamesText` when it's empty |

### GameTiles

The games as cards. Joining needs no form: a player takes the name this browser had last, or an animal's.

| Option                       | What it does                                                   |
| ---------------------------- | -------------------------------------------------------------- |
| `tile`                       | `game => content`, something of the game's own on its card     |
| `onPlay`                     | `game => ...`, in place of playing or joining                  |
| `watch`, `bin`               | `false` leaves out Watch, or the bin (which takes two presses) |
| `emptyTitle`, `emptyMessage` | What an empty list says                                        |
| `games`                      | The games to show, in place of following the server's list     |

### Join

| Option | What it does |
| --- | --- |
| `gameId` | The game. The router fills it in from the address |
| `quick` | `true` joins at once, with no form |
| `formInputs` | The form's fields. Only `name` reaches [the built-in join route](../docs/LOBBY.md#what-joining-carries) |
| `playUrl` | Where to go once in; the play screen by default |
| `backHref` | Where Back goes, and a game that's gone; the hub by default |
| `toolbar` | `{ heading, backText, joinText }` |
| `containerComponent` | A component of your own around the form, given `containerText` or `containerTextProvider(game)` |

### Create

| Option               | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `formInputs`         | The form's fields. All of them become the game's `options`     |
| `toolbar`            | `{ heading, backText, backHref, createText }`                  |
| `containerComponent` | A component of your own around the form, given `containerText` |

Extend it and write `createBody()` to change what's sent.

### ExitDialog

Asks whether to leave the game: `new ExitDialog({ gameId, playerId })`.

| Option               | What it does                                                  |
| -------------------- | ------------------------------------------------------------- |
| `gameId`, `playerId` | Whose seat to give up; the game this page is on by default    |
| `label`              | The checkbox, ticked to begin with: "Remove me from the game" |
| `confirmLabel`       | The button that leaves: "Exit"                                |
| `endLabel`           | Adds a button that ends the game for everyone                 |
| `beforeExit`         | Runs first; return `false` to stay                            |
| `onExit`             | Runs once the seat is given up, before leaving                |
| `hubUrl`             | Where the player goes; the hub by default                     |

If the seat can't be given up, a notice says why and the player still leaves.

## A game's screen

### Stage

The play area, filling the room it's given. `stage.context` draws in CSS pixels, `stage.width` by `stage.height`, and `stage.toBoard(event)` is where a pointer is on it.

| Option     | What it does                                                                          |
| ---------- | ------------------------------------------------------------------------------------- |
| `onResize` | `({ width, height, ratio, context }) => ...`, at first and on each change: draw again |

### JoinCard

A QR code a phone on the same network can open, and its address.

| Option   | What it does                               |
| -------- | ------------------------------------------ |
| `gameId` | The game to join                           |
| `size`   | The code's width in pixels, 240 by default |

`QRCode` is the code alone: `new QRCode({ src, qrCodeConfig: { width: 256 } })`.

### SoundToggle

A mute button for what `createSound` made.

| Option  | What it does                         |
| ------- | ------------------------------------ |
| `sound` | The sound                            |
| `icons` | `{ on, off }`, in place of 🔊 and 🔇 |

### View, Toolbar and Body

A screen with a bar along the top: extend `View`, pass it `toolbar: { heading, left, right }`, and add to `this._body`. Set `Body.backgroundImage` once at startup for a slowly drifting picture behind every view.
