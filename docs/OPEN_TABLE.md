# An open table

Not everything is a game with seats. A scoreboard on the wall, a shopping list or a shared shelf is one thing that anyone who opens the page can change. `createTable` is that.

Write how a change is made once, where the server and the page can both import it:

```js
// shared/ops.js
export const apply = (state, op) => ({ ...state, [op.who]: (state[op.who] ?? 0) + op.by });
```

```js
// server.js
import { Server, basicGameRoutes, createTable } from '@vanilla-bean/web-game-framework';
import { apply } from './shared/ops.js';

const routes = basicGameRoutes();

new Server({
	port: 'auto',
	Game: createTable({ apply, initial: () => ({}) }),
	table: true,
	database: './data/games.json',
	router: server => request => routes(request, server),
	static: true,
});
```

```js
// The page
import { openTable } from '@vanilla-bean/web-game-framework/client';
import { apply } from './shared/ops.js';

const table = await openTable({ apply, onState: state => draw(state) });

table.change({ who: 'Waffles', by: 1 });
```

`table: true` keeps one table in being: the saved one, or a new one. The page finds it by itself, and needs the game routes to open it.

## What happens to a change

It shows on this page at once, before the server has heard of it. Then:

- **Taken:** every page is sent the new state.
- **Turned down:** it's taken back, and the page says why.
- **No answer:** it's kept in the browser and sent again when the connection is back. If the table had taken it after all, it isn't made twice.

So `apply` must return a new state rather than change the one it's given, and give the same answer on both sides: no clock and no dice in it. Put those in the change itself.

## Turning a change down

Refuse it in `apply`, with the `refuse` that a page can import too:

```js
// shared/ops.js
import { refuse } from '@vanilla-bean/web-game-framework/core/actions';

export const apply = (state, op) => {
	if (!Number.isInteger(op.by)) refuse('Points are whole numbers');

	return { ...state, [op.who]: (state[op.who] ?? 0) + op.by };
};
```

The page that made the change doesn't draw it. The server has the last word, and its reason is what the page shows.

Anyone who can open the page can change the table, and it doesn't keep who changed what.
