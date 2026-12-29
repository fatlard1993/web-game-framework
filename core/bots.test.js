import { expect, test } from 'bun:test';

import Game from './Game.js';

const quiet = { info() {}, debug() {}, warning() {}, error() {} };
const server = () => ({ games: {}, socketBroadcast() {}, publish() {} });

test("createPlayer can't unmark a bot", () => {
	class Party extends Game {
		createPlayer() {
			return { bot: false, score: 0 };
		}
	}
	const game = new Party({ server: server(), logger: quiet });

	expect(game.addPlayer('Gizmo', { bot: true })).toMatchObject({ bot: true, score: 0 });
	game.dispose();
});

test('watchers are counted into every view, and a change runs onWatchers and publishes', () => {
	const published = [];
	const seen = [];

	class Show extends Game {
		onWatchers(count) {
			seen.push(count);
		}
	}
	const game = new Show({ server: { ...server(), publish: g => published.push(g.watchers) }, logger: quiet });

	game.setWatchers(1);
	game.setWatchers(1);
	game.setWatchers(0);

	expect(seen).toEqual([1, 0]);
	expect(published).toEqual([1, 0]);
	expect(game.toClient().watchers).toBe(0);
	game.dispose();
});
