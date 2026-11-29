import { expect, test } from 'bun:test';

import { refuse } from './actions.js';
import { createTable } from './table.js';

const quiet = { info() {}, debug() {}, warning() {}, error() {} };
const apply = (state, op) => {
	if (op.by > 10) refuse('Too many points at once');

	return { ...state, [op.who]: (state[op.who] ?? 0) + op.by };
};

test("anyone's page changes an open table, seated or not; a change is all its ops or none", () => {
	const Table = createTable({ apply, initial: () => ({ Ana: 0 }) });
	const table = new Table({ server: { games: {}, socketBroadcast() {}, publish() {} }, logger: quiet });

	expect(
		table.act(null, 'ops', {
			ops: [
				{ who: 'Ana', by: 2 },
				{ who: 'Bo', by: 1 },
			],
		}),
	).toEqual({
		ok: true,
		result: { version: 1 },
	});
	expect(
		table.act(null, 'ops', {
			ops: [
				{ who: 'Ana', by: 1 },
				{ who: 'Bo', by: 99 },
			],
		}),
	).toEqual({
		ok: false,
		error: 'Too many points at once',
	});
	expect(table.viewFor(null)).toMatchObject({ state: { Ana: 2, Bo: 1 }, version: 1 });

	const again = new Table({
		server: { games: {}, socketBroadcast() {}, publish() {} },
		logger: quiet,
		saveState: table.toSaveState(),
	});

	expect(again.viewFor(null)).toMatchObject({ state: { Ana: 2, Bo: 1 }, version: 1 });
	table.dispose();
	again.dispose();
});

test("a game that isn't open still takes actions from its players alone", async () => {
	const { default: Game } = await import('./Game.js');
	const game = new Game({ server: { games: {}, socketBroadcast() {}, publish() {} }, logger: quiet });

	game.actions = { poke: () => 'poked' };
	expect(game.act(null, 'poke')).toEqual({ ok: false, error: 'Not a player in this game' });
	game.dispose();
});
