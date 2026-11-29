import { expect, test } from 'bun:test';

import Game from './Game.js';

const quiet = { info() {}, debug() {}, warning() {}, error() {} };
const server = () => ({ games: {}, socketBroadcast() {}, publish() {} });

test('a bot is marked, always here, and left out of the people here; a person who closes the page is not here', () => {
	const game = new Game({ server: server(), logger: quiet });
	const robot = game.addPlayer('Robo', { bot: true });
	const person = game.addPlayer('Ana');

	game.setOnline(robot.id, false);
	expect(robot.bot).toBe(true);
	expect(game.isBot(robot.id)).toBe(true);
	expect(game.online.has(robot.id)).toBe(true);
	expect(game.people().map(({ name }) => name)).toEqual(['Ana']);

	game.setOnline(person.id, false);
	expect(game.people()).toEqual([]);
	game.dispose();
});

test("a saved game's bots are here again when it loads, and createPlayer can't unmark one", () => {
	class Party extends Game {
		createPlayer() {
			return { bot: false, score: 0 };
		}
	}
	const first = new Party({ server: server(), logger: quiet });
	const robot = first.addPlayer('Robo', { bot: true });

	expect(robot.bot).toBe(true);

	const again = new Party({ server: server(), logger: quiet, saveState: first.toSaveState() });

	expect(again.online.has(robot.id)).toBe(true);
	first.dispose();
	again.dispose();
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
