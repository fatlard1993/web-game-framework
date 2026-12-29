import { expect, test } from 'bun:test';

import Game from './Game.js';
import Server from './Server.js';

const quietGame = () => {
	const sent = [];
	const game = new Game({
		server: { games: {}, socketBroadcast: data => sent.push(data) },
		logger: { info() {}, error() {} },
	});

	return { game, sent };
};

test('a presence that changes nothing, or of nobody, is not said', () => {
	const { game, sent } = quietGame();
	const seen = [];

	game.onPresence = (id, online) => seen.push([id, online]);

	const { id } = game.addPlayer('Waffles');

	game.setOnline(id, false);
	game.setOnline(id, false);
	game.setOnline('nobody', true);
	expect(seen).toEqual([[id, false]]);
	expect(sent.filter(({ update }) => update === 'presence')).toHaveLength(1);
	expect(game.online.has('nobody')).toBe(false);
});

test('a page announced to watch is counted to its game, and moving to another game counts it there instead', () => {
	const { game } = quietGame();
	const { game: other } = quietGame();
	const page = { data: {}, send() {} };
	const server = {
		games: { [game.id]: game, [other.id]: other },
		clients: { page },
		_sendView() {},
		_countWatchers: Server.prototype._countWatchers,
		_onLeaving: Server.prototype._onLeaving,
		_leftPage() {},
	};

	Server.prototype._onPage.call(server, page, { gameId: game.id, watch: true });
	expect(game.watchers).toBe(1);

	Server.prototype._onPage.call(server, page, { gameId: other.id, watch: true });
	expect([game.watchers, other.watchers]).toEqual([0, 1]);

	Server.prototype._onPage.call(server, page, { left: other.id });
	expect(other.watchers).toBe(0);
});

test('a page can watch several games at once: each counts it, sends it its view, and is told of its changes', () => {
	const { game } = quietGame();
	const { game: other } = quietGame();
	const viewed = [];
	const page = { data: {}, send() {} };
	const server = {
		games: { [game.id]: game, [other.id]: other },
		clients: { page },
		_sendView: (socket, shown) => viewed.push(shown.id),
		_countWatchers: Server.prototype._countWatchers,
		_onWatchingMany: Server.prototype._onWatchingMany,
	};

	Server.prototype._onPage.call(server, page, { watch: true, gameIds: [game.id, other.id, 'nope'] });

	expect([game.watchers, other.watchers]).toEqual([1, 1]);
	expect(viewed).toEqual([game.id, other.id]);

	Server.prototype._onPage.call(server, page, { watch: true, gameIds: [other.id] });
	expect([game.watchers, other.watchers]).toEqual([0, 1]);

	const sent = [];

	page.send = data => sent.push(JSON.parse(data).update);
	Server.prototype.gameBroadcast.call(server, other.id, { update: 'boom' });
	Server.prototype.gameBroadcast.call(server, game.id, { update: 'elsewhere' });
	expect(sent).toEqual(['boom']);
});
