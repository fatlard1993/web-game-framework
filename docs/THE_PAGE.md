# The page

A page shows what the server sends and asks for what its player wants. Everything here comes from `@vanilla-bean/web-game-framework/client`, and the pieces of a screen from `@vanilla-bean/web-game-framework/ui`. The views themselves are [@vanilla-bean/components](https://fatlard1993.github.io/vanilla-bean-components/).

## Opening a game

```js
import { enterGame } from '@vanilla-bean/web-game-framework/client';

const { playerId } = await enterGame(gameId, {
	onState: view => this.draw(view),
	notMember: () => (window.location.href = href(paths.start)),
	owner: this,
});
```

It opens the game as the player this browser joined as. `onState` hears [the page's view](THE_GAME.md#what-each-page-sees) at once, after every change, and again when a lost connection comes back, so `draw` should be able to draw from any view alone.

| Option | What it's for |
| --- | --- |
| `owner` | The view showing the game. When it's destroyed, the page stops following |
| `notMember` | This browser has no seat in the game |
| `gone` | The game was deleted. Without one, a notice says so and the page goes to `home`, the start screen by default |
| `failed` | It couldn't be loaded, which doesn't mean it's gone. Without one, a notice says why |
| `watch: true` | Watch rather than play |
| `onUpdate` | The game's other messages: someone coming or going, and [broadcasts](STREAMING.md) of your own |

## Asking for something

```js
const { ok, result, error } = await act('play', { card });
```

A refusal shows as a notice beside what was pressed. For something sent many times a second, where a notice would be noise, pass `{ quiet: true }` as the third argument.

## Controls

```js
import { act, createInput, isTouch } from '@vanilla-bean/web-game-framework/client';

const input = createInput({ onPress: name => name === 'action' && act('jump') });

input.every(50, () => act('steer', input.direction(), { quiet: true }));
if (isTouch()) input.hold(leftButton.elem, 'left');
this.addCleanup('input', () => input.destroy());
```

The controls are named `up`, `down`, `left`, `right` and `action`, held by the arrow keys, WASD, and space or Enter. Pass `keys: { fire: ['f'] }` for a set of your own.

- `input.held(name)` and `input.direction()` say what's held now.
- `input.hold(element, name)` makes an on-screen button hold a control while a finger is on it.
- `input.pointer(area, { onDown, onMove, onUp })` follows a finger or the mouse over a play area, in its own pixels. A press that starts just outside still counts.

Nothing is heard while a dialog is open or someone is typing, and nothing stays held when the window loses focus. A game drawn by another engine asks `inputBlocked(event)` before acting on a key or press of its own.

## The play area

```js
import { Stage } from '@vanilla-bean/web-game-framework/ui';

const stage = new Stage({ appendTo: this._body, onResize: () => this.draw(this.view) });

stage.context.fillRect(0, 0, stage.width, stage.height);
```

`Stage` fills the room it's given, usually all of the screen under the bar. Its canvas is kept sharp at the screen's own density while you draw in ordinary pixels.

## Sound

```js
import coin from './sounds/coin.mp3';
import level from './sounds/level.mp3';

const sound = createSound({ effects: { coin }, music: { level } });

sound.music('level'); // loops, and crossfades from the track before
sound.play('coin'); // can overlap itself
```

Browsers keep a page silent until it's first touched. What you ask for before then plays once it is.

- An effect can be a function, `({ context, output }) => ...`, that makes the sound itself with Web Audio.
- `sound.loop('engine', true)` keeps an effect going until you pass `false`.
- `sound.playUrl(address)` plays something that arrived during the game, and resolves with how long it lasts.
- `channels: ['voices']` adds a volume of your own beside `effects` and `music`.
- `setVolume` and `toggleMute` are remembered in the browser. `hush(channel, true)` is only for now, as when [a TV has the sound](TV.md).

`new SoundToggle({ sound })` from the UI is the mute button.

## Phones

- `stayAwake()` keeps the screen on, and returns how to let it sleep. Browsers allow it only on `https` or `localhost`, so on a plain `http` address it does nothing.
- `nudge({ color: 'gold' })` buzzes the phone and flashes the screen, for a moment that's one player's own. An iPhone can't buzz, so give it a color.
- `stayFresh({ isBusy })` reloads a page left open once the server has a newer build of it, but not while `isBusy()` says something would be lost.
- `fitToKeyboard()`, from `@vanilla-bean/components/utils`, keeps the keyboard from covering what's being typed in.

A new game has the last two set up already.
