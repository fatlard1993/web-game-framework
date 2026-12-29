# web-game-framework

Multiplayer web games that people join from the phone in their hand. You write the rules once, on a [Bun](https://bun.sh) server; the framework sends each page its own view of the game over a WebSocket, and brings the lobby, the join codes, the controls, the sound and the saves.

<p align="center"><a href="https://fatlard1993.github.io/web-game-framework/"><img src="docs/img/read-the-docs.svg" alt="Read the docs at fatlard1993.github.io/web-game-framework" width="400"></a></p>

![Doodle Duel in the middle of a turn. A TV shows a half-guessed drawing of a rocket, the three players and their wrong guesses; one phone has the drawing and its pens, the other a keyboard with "rock" typed so far](docs/img/playing.png)

That is [Doodle Duel](https://github.com/fatlard1993/doodle-duel), one of the [games made with it](docs/EXAMPLES.md): one game on the server, and three pages that each show something different of it.

## Start a game

With [Bun](https://bun.sh) installed:

```sh
bunx --package @vanilla-bean/web-game-framework new-game moon-game --title "Moon Game"
cd moon-game
bun install
bun run dev
```

Open http://localhost:3000, or the port the terminal names if that one was busy. What you have is already a game: everyone is an animal in one field, catching stars. The ➕👫 button shows a code, and a phone on the same Wi-Fi that scans it is in.

![The new game: its first screen on a phone, eight animals to pick from and a Play button; and the game on a phone held sideways, a fox, a frog and an octopus among the stars with their scores along the top](docs/img/new-game.png)

[Getting started](docs/GETTING_STARTED.md) goes from there to a rule of your own.

## How it works

The truth of a game is one object on the server. A player's page asks it to do something, and every page on the game is sent what it should show next.

```js
// Game.js, on the server
import { Game, refuse } from '@vanilla-bean/web-game-framework';

export default class Quiz extends Game {
	state = { answers: {} };

	actions = {
		answer(player, { choice } = {}) {
			if (this.state.answers[player.id]) refuse('You already answered');
			this.state.answers[player.id] = choice;
		},
	};

	// Each page sees who has answered, and only its own player's answer
	viewFor(playerId) {
		return { answered: Object.keys(this.state.answers), mine: this.state.answers[playerId] };
	}
}
```

```js
// On the page
import { act, enterGame } from '@vanilla-bean/web-game-framework/client';

await enterGame(gameId, { onState: view => draw(view) });

act('answer', { choice: 'B' });
```

There is no state to keep in step on the page, and no message to design. A page can't act as somebody else, a refusal shows up as a notice where it was pressed, and a phone that loses its connection is sent the game again when it's back.

## What it does

### Gets people in

A lobby that keeps itself current, joining with or without typing a name, and a QR code with an address a phone can really open, even when you opened the game as `localhost`.

![The lobby drawn as tiles: three games, each with its players, a Join button, or Play where this browser already has a seat, and buttons to watch it or bin it](docs/img/tiles.png)

More in [Getting players in](docs/LOBBY.md).

### Puts the show on a TV

Any page can watch without playing. The game knows when one does, so phones can turn into remotes and leave the big picture, and the sound, to the TV.

![Doodle Duel on a TV, waiting for players: one of two is here, beside a large code to scan](docs/img/tv-waiting.png)

More in [A TV and phones](docs/TV.md).

### Plays on whatever they have

Arrow keys and WASD, on-screen buttons and a finger on the play area go through one set of controls. The play area fills the screen, sounds wait for the first tap as browsers insist, and a phone stays awake and buzzes on your turn.

More in [The page](docs/THE_PAGE.md).

### Remembers

Give it a file path and every game is saved soon after a change, and again on the way out. When your state changes shape, a migration brings old saves along.

More in [Saving games](docs/SAVING.md).

## What it isn't for

It runs one server on one machine, holds every game in memory and saves to a JSON file. That suits a house, a party or an office, not thousands of strangers. There are no accounts, and anyone who can reach the server can make and delete games. The server decides everything, so a fast shooter would need prediction on the page that you'd write yourself.

## Adding it to a project

```sh
bun add @vanilla-bean/web-game-framework @vanilla-bean/components
```

The pages are built with [@vanilla-bean/components](https://github.com/fatlard1993/vanilla-bean-components), which the framework needs beside it. The server needs Bun; the pages target the last two versions of Chrome, Edge, Firefox and Safari.

## Learn more

Every page, also as a site at [fatlard1993.github.io/web-game-framework](https://fatlard1993.github.io/web-game-framework/):

- [Getting started](docs/GETTING_STARTED.md): a new game, what's in it, and a first rule of your own.
- [The game, on the server](docs/THE_GAME.md): actions, views, time, and who's here.
- [The page](docs/THE_PAGE.md): showing the game, controls, sound, and phones.
- [Getting players in](docs/LOBBY.md): the lobby, joining, seats and private games.
- [A TV and phones](docs/TV.md): pages that watch, and phones as remotes.
- [Saving games](docs/SAVING.md): what's saved and when, and changing its shape later.
- [An open table](docs/OPEN_TABLE.md): one shared thing anyone can change, with no seats.
- [Streaming changes](docs/STREAMING.md): for a world too big to send whole.
- [Hosting a game](docs/HOSTING.md): running it for real, and what's open to whom.
- [What makes it feel good](GAME_RULES.md): how a game on the framework is written, for you and for Claude.
- [UI options](ui/README.md): every option of the lobby's views and the pieces of a screen.
- [Games made with it](docs/EXAMPLES.md): real ones, with their code.
- [Working on the framework](docs/DEVELOPMENT.md): its tests, and how these docs are made.

## License

MIT
