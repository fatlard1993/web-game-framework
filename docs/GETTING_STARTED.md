# Getting started

This goes from nothing to a game with a rule you wrote. It needs [Bun](https://bun.sh), and takes a terminal, an editor and, for the good part, a phone on the same Wi-Fi.

## Make a game

```sh
bunx --package @vanilla-bean/web-game-framework new-game moon-game --title "Moon Game"
cd moon-game
bun install
bun run dev
```

The folder has to be new or empty. `--title` is what players see; `--description` and `--color` set the rest of its face: the page, the web manifest, the icon and its README. Leave them out and it takes a color from its name.

Open http://localhost:3000, or the port the terminal names if that one was busy. Pick an animal, press Play, and catch stars with the arrow keys or by holding the mouse where you want to go.

Now press ➕👫 and scan the code with a phone. Both of you are in the same field.

![A dialog over the game with a QR code, and under it the address it opens](img/join-card.png)

If the phone can't open it, the computer's firewall is the usual reason: it has to let the port in.

While `bun run dev` runs, saving a file rebuilds the page and reloads every open browser, phones too.

## What's in it

| File | What it's for |
| --- | --- |
| `rules.js` | What the game is: the field, the speeds, how a tick moves things on. The server and the page both import it, so they can't disagree |
| `Game.js` | One running game, on the server: its state, what a player can do, what each page is sent |
| `Game.test.js` | The rules, tested without a browser: `bun test` |
| `server.js` | The server, a few lines you'll rarely touch |
| `client/index.js` | Which view each address shows |
| `client/Start.js` | The first screen |
| `client/Play.js` | The game as a player sees it |
| `CLAUDE.md` | The same map for Claude Code, which also reads the framework's [GAME_RULES.md](../GAME_RULES.md) through it |

The framework's own lobby is there as well, at `/#/hub`, for more than one game at a time.

## Add a rule

Let's have players cheer: press space and 🎉 shows beside your animal, on everyone's screen, for a second and a half. It goes through every part of a game once.

**The rule**, at the end of `rules.js`:

```js
/** How long a cheer shows, in ms */
export const CHEER_MS = 1500;
```

**What a player can do**, in `Game.js`. Import `CHEER_MS` beside `TICK_MS`, then add an action:

```js
actions = {
	cheer(player) {
		if (this.state.cheering[player.id]) refuse('You are already cheering');

		this.state.cheering[player.id] = true;
		this.after(CHEER_MS, () => {
			delete this.state.cheering[player.id];
			this.publish();
		});
	},
	// steer(...) stays as it is
};
```

Every page is sent the game again after an action, by itself. The end of the cheer isn't an action, it's time passing, so that one calls `publish()`.

**Where it's kept.** Still in `Game.js`, start it empty in the constructor, beside `this.state.caught = []`:

```js
this.state.cheering = {};
```

A cheer isn't worth saving, so name it among what's never written to disk:

```js
static transient = ['headings', 'caught', 'cheering'];
```

**What pages are sent.** This game's view is what it saves, plus what it adds by name, so add it:

```js
viewFor() {
	return {
		state: this.savedState(),
		caught: this.state.caught,
		cheering: this.state.cheering,
		players: this.toClient().players,
	};
}
```

**Showing it**, in `client/Play.js`. Space is already the main action of the framework's controls; have it cheer:

```js
const input = createInput({ onPress: name => name === 'action' && act('cheer') });
```

A phone has no space bar, so put a button in the bar, before the `SoundToggle`:

```js
new Button({ textContent: '🎉', title: 'Cheer', onPointerPress: () => act('cheer') }),
```

And in `draw`, where each player's animal is drawn:

```js
context.fillText(
	view.cheering[player.id] ? `${player.name}🎉` : player.name,
	left + spot.x * factor,
	top + spot.y * factor,
);
```

Press space, then press it again at once: the second is turned down, and the page says so in the words you gave `refuse`.

**A test**, in `Game.test.js`, with no server and no browser:

```js
test('a cheer shows to everyone, and only one at a time', () => {
	const game = newGame();
	const fox = game.addPlayer('🦊');

	expect(game.act(fox.id, 'cheer')).toEqual({ ok: true });
	expect(game.viewFor(fox.id).cheering).toEqual({ [fox.id]: true });
	expect(game.act(fox.id, 'cheer')).toEqual({ ok: false, error: 'You are already cheering' });
	game.dispose();
});
```

## Make it yours

Most games replace `rules.js`, then the state and actions in `Game.js`, then `Play.js`, and keep the rest. Good next reads:

- [The game, on the server](THE_GAME.md), for hidden hands, turns with a clock, and computer players.
- [The page](THE_PAGE.md), for controls, sound and phones.
- [What makes it feel good](../GAME_RULES.md), a short list of what players asked for over and over.

To call it something else later, `bunx rename-game "Star Catchers"` in its folder changes the title everywhere it shows. After moving to a newer framework, `bunx upgrade-game` brings the game's own files up to how a new one is made, touching only what's missing.
