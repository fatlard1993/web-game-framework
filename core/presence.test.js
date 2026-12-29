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

test('a player who joins is here; one whose page closes is still a player, but not here', () => {
	const { game, sent } = quietGame();
	const seen = [];

	game.onPresence = (id, online) => seen.push([id, online]);

	const { id } = game.addPlayer('Ben');

	expect(game.toClient().players).toEqual([{ id, name: 'Ben', online: true }]);
	game.setOnline(id, false);
	expect(game.toClient().players).toEqual([{ id, name: 'Ben', online: false }]);
	expect(game.players.has(id)).toBe(true);
	expect(seen).toEqual([[id, false]]);
	expect(sent.at(-1)).toMatchObject({ update: 'presence', id, online: false });

	game.setOnline(id, false);
	expect(seen).toHaveLength(1);
	game.setOnline('nobody', true);
	expect(game.online.has('nobody')).toBe(false);
});

test("a page's announcement makes its player here, and its last page closing makes them gone after a moment", async () => {
	const { game } = quietGame();
	const { id } = game.addPlayer('Ada');
	const server = { games: { [game.id]: game }, clients: {}, _sendView() {} };
	const page = { data: {}, send() {} };

	game.setOnline(id, false);
	Server.prototype._onPage.call(server, page, { gameId: game.id, playerId: id, secret: game.secrets.get(id) });
	expect(game.online.has(id)).toBe(true);

	const wait = Server.LEFT_AFTER_MS;

	Server.LEFT_AFTER_MS = 10;
	try {
		// Another page still open on the same player: still here
		server.clients.other = { data: { presence: { gameId: game.id, playerId: id } } };
		Server.prototype._leftPage.call(server, page.data.presence);
		await Bun.sleep(30);
		expect(game.online.has(id)).toBe(true);

		delete server.clients.other;
		Server.prototype._leftPage.call(server, page.data.presence);
		await Bun.sleep(30);
		expect(game.online.has(id)).toBe(false);
	} finally {
		Server.LEFT_AFTER_MS = wait;
	}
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
	};

	Server.prototype._onPage.call(server, page, { gameId: game.id, watch: true });
	expect(game.watchers).toBe(1);

	Server.prototype._onPage.call(server, page, { gameId: other.id, watch: true });
	expect([game.watchers, other.watchers]).toEqual([0, 1]);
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

test("a page's first view comes as it arrives; saying again where it is, as it does now and then, gets an ordinary one", () => {
	const { game } = quietGame();
	const { id } = game.addPlayer('Ada');
	const firsts = [];
	const page = { data: {}, send() {} };
	const server = {
		games: { [game.id]: game },
		clients: { page },
		_sendView: (socket, shown, { first }) => firsts.push(first),
	};

	Server.prototype._onPage.call(server, page, { gameId: game.id, playerId: id, secret: game.secrets.get(id) });
	Server.prototype._onPage.call(server, page, { gameId: game.id, playerId: id, secret: game.secrets.get(id) });

	const back = { data: {}, send() {} };

	Server.prototype._onPage.call(server, back, { gameId: game.id, playerId: id, secret: game.secrets.get(id) });
	expect(firsts).toEqual([true, false, true]);
});

test('a page that leaves for the lobby, or for another game, leaves its player too, once a moment has passed', async () => {
	const { game } = quietGame();
	const { game: other } = quietGame();
	const { id } = game.addPlayer('Waffles');
	const { id: otherId } = other.addPlayer('Waffles');
	const page = { data: {}, send() {} };
	const server = {
		games: { [game.id]: game, [other.id]: other },
		clients: { page },
		_sendView() {},
		_leftPage: Server.prototype._leftPage,
		_onLeaving: Server.prototype._onLeaving,
		_countWatchers: Server.prototype._countWatchers,
	};
	const say = presence => Server.prototype._onPage.call(server, page, presence);
	const wait = Server.LEFT_AFTER_MS;

	Server.LEFT_AFTER_MS = 10;
	try {
		say({ gameId: game.id, playerId: id, secret: game.secrets.get(id) });
		say({ gameId: other.id, playerId: otherId, secret: other.secrets.get(otherId) });
		await Bun.sleep(30);
		expect([game.online.has(id), other.online.has(otherId)]).toEqual([false, true]);

		// Said late, of a game the page has moved on from: it's still on the other
		say({ left: game.id });
		await Bun.sleep(30);
		expect(other.online.has(otherId)).toBe(true);

		say({ left: other.id });
		expect(page.data.presence).toBeUndefined();
		await Bun.sleep(30);
		expect(other.online.has(otherId)).toBe(false);
	} finally {
		Server.LEFT_AFTER_MS = wait;
	}

	say({ gameId: game.id, watch: true });
	expect(game.watchers).toBe(1);
	say({ left: game.id });
	expect(game.watchers).toBe(0);
});
