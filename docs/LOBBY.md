# Getting players in

People arrive two ways: from the list of games, or by a code someone shows them. Both end in a seat, which the browser remembers.

## The lobby

A new game has it at `/#/hub`. It's a view you import and pass options:

```js
// client/index.js
import { Router } from '@vanilla-bean/components';
import { paths } from '@vanilla-bean/web-game-framework/client';
import { Create, Hub, Join } from '@vanilla-bean/web-game-framework/ui';

new Router({
	views: {
		[paths.start]: Start,
		[paths.play]: Play,
		[paths.watch]: Watch,
		[paths.hub]: Hub,
		[paths.create]: Create,
		[paths.join]: Join,
	},
	defaultPath: paths.start,
});
```

![The Hub as a list: a bar with Create a game, and a row for each game with Copy link, Show info, Join, Watch and how many players it has](img/hub.png)

On a phone each game is a card of its own:

<img src="img/hub-phone.png" alt="The Hub on a phone: each game's name and player count, with its buttons under them" width="320">

Extended with `tiles: true` it draws the games as tiles instead, with who's in each and no form to fill in:

```js
class Lobby extends Hub {
	constructor(options) {
		super({ ...options, tiles: true });
	}
}
```

![The Hub as tiles: each game a card with its players' names, and Play, Watch and a bin](img/tiles.png)

The tiles are also a component of their own, `GameTiles`, to put on your start screen. `tile: game => ...` adds something of your game's to each. Every option of these views is in [UI options](../ui/README.md).

## A lobby of your own

`watchGames` is the list without the drawing, kept current as games and players come and go:

```js
import { joinAndPlay, lastName, randomName, watchGames } from '@vanilla-bean/web-game-framework/client';

const stop = watchGames(({ games, loading, failed, retry }) => draw(games));

await joinAndPlay(game.id, { name: lastName() || randomName() });
```

Each game has `seat`, the player this browser is in it, if it's one. `joinAndPlay` goes back to that seat when there is one, takes a new one when there isn't, and opens the game. `randomName()` is something like "Otter 🦦", for a player who'd rather not type.

A game's list entry is what its `toClient()` returns, so add there what your lobby shows, like the round it's on.

## By a code

```js
import { JoinCard } from '@vanilla-bean/web-game-framework/ui';

new JoinCard({ gameId, appendTo: dialog });
```

![A dialog over a game with a QR code, and under it the address it opens](img/join-card.png)

It works out an address a phone can open. On a computer you probably opened the game as `localhost`, which a phone can't reach, so it asks the server for its address on the network. `joinUrl(gameId)` gives you the address alone.

## Seats

Joining gives the browser a secret for that player, and only a page with the secret can play as them, join again as them, or take them out of the game. So closing the page, or coming back tomorrow, is the same player. Another browser is another player.

- `seatOf(gameId)` is who this browser is in a game, and `seatedGames()` every game it sits in.
- `forgetSeat(gameId)` lets go of one here. The player stays in the game, and this browser can't be them again.
- `new ExitDialog({ gameId, playerId })` asks whether to leave and gives the seat up on the server.

## What joining carries

The built-in route takes a name and nothing else. To let a player bring a face or a team, send it as an action once they're in:

```js
await enterGame(gameId, { onState });
act('avatar', { kind: 'fox' }, { quiet: true });
```

`joinAndPlay` can send more in `body`, for a server whose join route is its own.

## Private games

A game made with `private: true` isn't listed. Whoever has its link can join:

```js
import { createGame } from '@vanilla-bean/web-game-framework/client';

await createGame({ body: { name: 'Just us', private: true } });
```

`watchGames` and `GameTiles` still list it for a browser that has a seat in it. The Hub drawn as a list doesn't.

Private means unlisted, not locked: its link is all it takes, and game ids are five letters and digits.

## Addresses

`paths` names every screen, and `href(paths.play, { gameId })` fills one in. Build links with it rather than writing them out. A game with different addresses gives the lobby's views the ones that differ: `paths: { hub: '/lobby' }`.
