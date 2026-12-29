import { expect, test } from 'bun:test';

import Game from './Game.js';

const quiet = { info() {}, debug() {}, warning() {}, error() {} };

test("a game that isn't open still takes actions from its players alone", () => {
	const game = new Game({ server: { games: {}, socketBroadcast() {}, publish() {} }, logger: quiet });

	game.actions = { poke: () => 'poked' };
	expect(game.act(null, 'poke')).toEqual({ ok: false, error: 'Not a player in this game' });
	game.dispose();
});
