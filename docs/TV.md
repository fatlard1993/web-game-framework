# A TV and phones

A game with a TV is one game with two kinds of page: the players' phones, and a page that watches. Put the watching page on whatever has the big screen.

![Doodle Duel in the middle of a turn: the TV has the drawing, the scores and the guesses; the phone drawing has its pens, and the phone guessing has a keyboard and a note to watch the TV](img/playing.png)

## A page that watches

```js
await enterGame(gameId, { watch: true, onState: view => this.draw(view) });
```

It needs no seat, and its view is `viewFor(null)`: make sure that one has no secrets in it, because everyone in the room is about to read it. In a new game, `/#/watch/<game>` is already there, showing the play view without the controls.

While it waits for players, a big [JoinCard](LOBBY.md#by-a-code) is the most useful thing it can show:

![The same TV before the game starts: one of two players is here, and there's a code to scan](img/tv-waiting.png)

## Phones that know

The game counts who's watching in `this.watchers`, and sends every page its view again when that changes. Put it in the view, and a phone can become a remote:

```js
viewFor(playerId) {
	return { ...this.shown(playerId), watchers: this.watchers };
}
```

```js
const remote = view.watchers > 0 && !this.options.watch;

sound.hush('music', remote);
sound.hush('effects', remote);
```

What works well on the phone then is only what's that player's: their hand, their pen, their buttons. Use `nudge({ color })` to bring their eyes back down when it's their turn.

`onWatchers(count)` on the game hears a TV come and go, if the rules should change with it.

## A TV nobody has to touch

`followGame` keeps a page on whichever game is worth watching, and moves on by itself when that one is deleted or a better one starts:

```js
import { followGame } from '@vanilla-bean/web-game-framework/client';

const stop = followGame(games => games.find(game => game.players.length > 1) ?? games[0], {
	onState: view => draw(view),
	onSwitch: game => (game ? showGame() : showWaiting()),
});
```

It chooses again when a game is made or deleted, and when a player comes or goes in the game it's showing. A change inside a game, such as a new round, doesn't make it look, and neither does someone joining a game it isn't showing.

`watchAll(gameIds, { onState: (gameId, view) => ... })` shows several at once.
