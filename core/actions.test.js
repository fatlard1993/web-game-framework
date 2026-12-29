import { expect, test } from 'bun:test';

import Game from './Game.js';
import { unsaveable } from './actions.js';

const quiet = { info() {}, debug() {}, warning() {}, error() {} };

class Tally extends Game {
	actions = {
		make() {
			return 'made-1';
		},
	};

	createPlayer() {
		return { color: 'teal' };
	}
}

test("what an action returns goes back with its answer, and only the game's own actions can be asked for", () => {
	const game = new Tally({ server: { games: {}, socketBroadcast() {} }, logger: quiet });
	const waffles = game.addPlayer('Waffles');

	expect(waffles.color).toBe('teal');
	expect(game.act(waffles.id, 'make')).toEqual({ ok: true, result: 'made-1' });
	expect(game.act(waffles.id, 'toString')).toMatchObject({ ok: false });
});

test('says where a save would not come back as it went', () => {
	expect(unsaveable({ state: { ok: [1, 'a', null] } })).toBeNull();
	expect(unsaveable({ state: { ships: new Map() } })).toBe('save.state.ships (a Map)');
	expect(unsaveable({ list: [1, undefined] })).toBe('save.list[1] (undefined)');
	expect(unsaveable({ at: new Date() })).toBe('save.at (a Date instance)');
	expect(unsaveable({ speed: Infinity })).toBe('save.speed (Infinity)');
});

test('a broadcast is followed by afterBroadcast', () => {
	const told = [];
	const game = new Tally({ server: { games: {}, socketBroadcast() {} }, logger: quiet });

	game.afterBroadcast = key => told.push(key);
	game.broadcast('news', { x: 1 });
	expect(told).toEqual(['news']);
});
