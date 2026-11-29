import os from 'os';
import path from 'path';
import fs from 'fs';

import { hotReload } from '@vanilla-bean/components/app';

import Server from './Server.js';
import Database from './Database.js';
import Game from './Game.js';

const quietLogger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };

// Not development: serve would watch and build a client, and devConsole would read the terminal
const nodeEnv = process.env.NODE_ENV;

beforeAll(() => (process.env.NODE_ENV = 'production'));
afterAll(() => (process.env.NODE_ENV = nodeEnv));

const temporaryFilePath = () =>
	path.join(os.tmpdir(), `server-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);

describe('Server database option', () => {
	let server;
	let filePath;

	beforeEach(() => {
		filePath = temporaryFilePath();
	});

	afterEach(() => {
		server?.httpServer?.stop(true);
		server = null;
		fs.rmSync(filePath, { force: true });
	});

	test('accepts a Database instance', () => {
		const database = new Database({ filePath, logger: quietLogger });
		server = new Server({ port: 0, exit: false, database, logger: quietLogger });

		expect(server.database).toBe(database);
	});

	test('accepts a file path string and constructs a Database from it', () => {
		server = new Server({ port: 0, exit: false, database: filePath, logger: quietLogger });

		expect(server.database).toBeInstanceOf(Database);
		expect(server.database.options.filePath).toBe(filePath);
	});

	test('a working copy named in GAME_DATABASE saves to its own file, started from the live saves, and leaves the live file be', () => {
		const own = temporaryFilePath();

		fs.writeFileSync(filePath, JSON.stringify({ games: { a: { id: 'a' } } }));
		process.env.GAME_DATABASE = own;
		try {
			server = new Server({ port: 0, exit: false, database: filePath, logger: quietLogger });

			expect(server.database.options.filePath).toBe(own);
			expect(JSON.parse(fs.readFileSync(own, 'utf8'))).toEqual({ games: { a: { id: 'a' } } });

			// Its own once it has one: the live saves aren't copied over it again
			fs.writeFileSync(own, JSON.stringify({ games: {} }));
			server = new Server({ port: 0, exit: false, database: filePath, logger: quietLogger });
			expect(JSON.parse(fs.readFileSync(own, 'utf8'))).toEqual({ games: {} });
		} finally {
			delete process.env.GAME_DATABASE;
			fs.rmSync(own, { force: true });
		}
	});

	test('a working copy named in GAME_BUILD builds its page there and serves it from there', () => {
		process.env.GAME_BUILD = '/tmp/working-build';
		try {
			server = new Server({ port: 0, exit: false, static: true, logger: quietLogger });
			expect(server.statics).toEqual({ root: '/tmp/working-build' });

			server = new Server({ port: 0, exit: false, static: { root: 'mine' }, logger: quietLogger });
			expect(server.statics).toEqual({ root: 'mine' });
		} finally {
			delete process.env.GAME_BUILD;
		}
	});

	test('throws on a database option that is neither instance nor string', () => {
		expect(() => new Server({ port: 0, exit: false, database: 42, logger: quietLogger })).toThrow(
			'Database instance or a file path',
		);
		expect(() => new Server({ port: 0, exit: false, database: { filePath }, logger: quietLogger })).toThrow(
			'Database instance or a file path',
		);
	});

	test('runs without a database', () => {
		server = new Server({ port: 0, logger: quietLogger });

		expect(server.database).toBeUndefined();
	});
});

describe('Server sockets', () => {
	let server;
	let directory;

	beforeAll(async () => {
		directory = fs.mkdtempSync(path.join(os.tmpdir(), 'server-test-'));
		fs.writeFileSync(path.join(directory, 'index.js'), 'globalThis.loaded = true;\n');
		await hotReload.watch({ entrypoints: [path.join(directory, 'index.js')], outdir: path.join(directory, 'build') });
		server = await new Server({ port: 0, logger: quietLogger }).ready;
	});

	afterAll(() => {
		server.httpServer.stop(true);
		hotReload.stop();
		fs.rmSync(directory, { recursive: true, force: true });
	});

	// The ws client, not the test DOM's WebSocket, which sends the test page's origin: another site, to this server
	const connect = async socketPath => {
		const { WebSocket: NodeSocket } = await import('ws');
		const socket = new NodeSocket(`ws://localhost:${server.port}${socketPath}`);

		await new Promise((resolve, reject) => {
			socket.on('open', resolve);
			socket.on('error', reject);
		});
		await new Promise(resolve => setTimeout(resolve, 50));

		return socket;
	};

	test('a game socket is a client', async () => {
		const socket = await connect('/ws');

		expect(Object.keys(server.clients)).toHaveLength(1);

		socket.close();
		await new Promise(resolve => setTimeout(resolve, 50));
	});

	test("another site's page can't open a game socket, or write; a socket from no browser can", async () => {
		const { WebSocket: NodeSocket } = await import('ws');
		const opens = origin =>
			new Promise(resolve => {
				const socket = new NodeSocket(`ws://localhost:${server.port}/ws`, { headers: origin ? { origin } : {} });

				socket.on('open', () => (socket.close(), resolve(true)));
				socket.on('error', () => resolve(false));
			});

		expect(await opens(`http://localhost:${server.port}`)).toBe(true);
		expect(await opens()).toBe(true);

		// The refusal is a Response the server makes, so Bun's own, not the test DOM's
		const DomResponse = globalThis.Response;

		globalThis.Response = (await Bun.fetch('data:,')).constructor;

		try {
			expect(await opens('https://evil.example')).toBe(false);

			const write = await Bun.fetch(`http://localhost:${server.port}/games`, {
				method: 'POST',
				headers: { origin: 'https://evil.example' },
			});

			expect(write.status).toBe(403);
		} finally {
			globalThis.Response = DomResponse;
		}
		await new Promise(resolve => setTimeout(resolve, 50));
	});

	test('a page reload socket is not a game client', async () => {
		const socket = await connect('/hotReload');

		expect(Object.keys(server.clients)).toHaveLength(0);

		socket.close();
	});
});

describe('Server requests', () => {
	let server;
	let DomResponse;

	// Responses the server makes are Bun's own, not the test DOM's
	beforeAll(async () => {
		DomResponse = globalThis.Response;
		globalThis.Response = (await Bun.fetch('data:,')).constructor;

		const router = () => request => {
			const { pathname } = new URL(request.url);

			if (pathname === '/full') throw Object.assign(new Error('Room is full'), { status: 409 });
			if (pathname === '/broken') throw new Error('a bug');
			if (pathname === '/hello') return new Response('hi');
		};

		server = await new Server({ port: 0, router, logger: quietLogger }).ready;
	});

	afterAll(() => {
		server.httpServer.stop(true);
		globalThis.Response = DomResponse;
	});

	test("answers the router's response, a 404 for what it leaves, and a thrown error in words", async () => {
		const get = pathname => Bun.fetch(new URL(pathname, server.url));

		expect(await (await get('/hello')).text()).toBe('hi');
		expect((await get('/nothing')).status).toBe(404);

		const full = await get('/full');

		expect(full.status).toBe(409);
		expect(await full.json()).toEqual({ error: 'Room is full' });
		expect((await get('/broken')).status).toBe(500);
	});

	test('a taken port rejects ready, saying so', async () => {
		const taken = new Server({ port: server.port, logger: quietLogger });

		await expect(taken.ready).rejects.toThrow(`Port ${server.port} is already in use`);
	});

	test('a game socket gets a short id', async () => {
		const { WebSocket: NodeSocket } = await import('ws');
		const socket = new NodeSocket(`ws://localhost:${server.port}/ws`);

		await new Promise(resolve => socket.on('open', resolve));
		await new Promise(resolve => setTimeout(resolve, 50));

		expect(Object.keys(server.clients)[0]).toMatch(/^[A-Za-z0-9]{5}$/);

		socket.close();
		await new Promise(resolve => setTimeout(resolve, 50));
	});
});

// A game whose constructor throws after the base class has registered it, like one whose world fails to generate
class FragileGame extends Game {
	constructor(options) {
		super(options);

		if (options.fail || options.saveState?.fail) throw new Error('world generation failed');
	}

	toSaveState() {
		return { ...super.toSaveState(), fail: this.options.fail };
	}
}

describe('Server status', () => {
	let DomResponse;

	beforeAll(async () => {
		DomResponse = globalThis.Response;
		globalThis.Response = (await Bun.fetch('data:,')).constructor;
	});

	afterAll(() => (globalThis.Response = DomResponse));

	const status = async options => {
		const server = await new Server({ port: 0, Game, logger: quietLogger, ...options }).ready;

		try {
			server.createGame({ name: 'one' }).addPlayer('Ada');
			server.createGame({ name: 'two' }).addPlayer('Bo');
			server.games[Object.keys(server.games)[1]].addPlayer('Cy');

			return await (await Bun.fetch(new URL('/.well-known/web-game', server.url))).json();
		} finally {
			server.httpServer.stop(true);
		}
	};

	test('says how many games are going and the players in them, never who', async () => {
		const report = await status();

		expect(report).toMatchObject({ connections: 0, games: 2, players: 3, metrics: [] });
		expect(report.uptime).toBeGreaterThanOrEqual(0);
		expect(report.memory).toBeGreaterThan(0);
		expect(JSON.stringify(report)).not.toContain('Ada');
	});

	test("adds the game's own numbers, and a status option that throws costs only those", async () => {
		expect((await status({ status: () => [{ label: 'deepest dig', value: 42 }] })).metrics).toEqual([
			{ label: 'deepest dig', value: 42 },
		]);

		const report = await status({
			status: () => {
				throw new Error('oops');
			},
		});

		expect(report).toMatchObject({ games: 2, metrics: [] });
	});

	test('lists each room with its player count and where to watch it', async () => {
		const { rooms } = await status();

		expect(rooms).toHaveLength(2);
		expect(rooms.find(room => room.name === 'two')).toMatchObject({ players: 2 });
		for (const room of rooms) expect(room.watch).toBe(`#/watch/${room.id}`);
	});

	test("a game's own watch path, or none", async () => {
		const [room] = (await status({ watch: '/spectate/:gameId' })).rooms;

		expect(room.watch).toBe(`#/spectate/${room.id}`);
		expect((await status({ watch: false })).rooms.map(({ watch }) => watch)).toEqual([null, null]);
	});
});

describe('Server games that fail to construct', () => {
	let server;
	let filePath;

	beforeEach(() => {
		filePath = temporaryFilePath();
	});

	afterEach(() => {
		server?.httpServer?.stop(true);
		server = null;
		fs.rmSync(filePath, { force: true });
	});

	const ready = database => new Promise(resolve => database.onReady(resolve));

	test('a failed create leaves nothing registered and saves nothing', async () => {
		const database = new Database({ filePath, logger: quietLogger });
		server = new Server({ port: 0, exit: false, database, Game: FragileGame, logger: quietLogger });
		await ready(database);

		expect(() => server.createGame({ name: 'broken', fail: true })).toThrow('world generation failed');
		await Promise.resolve();

		expect(Object.keys(server.games)).toEqual([]);
		expect(Object.keys(database.collections.games.read())).toEqual([]);
	});

	test('a successful create is registered and saved', async () => {
		const database = new Database({ filePath, logger: quietLogger });
		server = new Server({ port: 0, exit: false, database, Game: FragileGame, logger: quietLogger });
		await ready(database);

		const game = server.createGame({ name: 'fine' });
		await Promise.resolve();

		expect(server.games[game.id]).toBe(game);
		expect(Object.keys(database.collections.games.read())).toEqual([game.id]);
	});

	test('a saved game that cannot be restored is skipped with a warning, and the rest still load', async () => {
		fs.writeFileSync(
			filePath,
			JSON.stringify({ games: { good: { id: 'good', name: 'good' }, bad: { id: 'bad', name: 'bad', fail: true } } }),
		);

		const warnings = [];
		const logger = { ...quietLogger, warning: (message, data) => warnings.push({ message, data }) };
		const database = new Database({ filePath, logger: quietLogger });
		server = await new Server({ port: 0, exit: false, database, Game: FragileGame, logger }).ready;
		await ready(database);

		expect(Object.keys(server.games)).toEqual(['good']);
		expect(warnings).toEqual([
			{
				message: 'Skipping a saved game that could not be restored',
				data: { gameId: 'bad', error: 'world generation failed' },
			},
		]);
	});
});

test("the build the server serves is its index.html's time and size, and null with none", async () => {
	const { mkdtemp, writeFile, rm } = await import('fs/promises');
	const { tmpdir } = await import('os');
	const { join } = await import('path');
	const dir = await mkdtemp(join(tmpdir(), 'wgf-build-'));
	const server = { buildDir: dir };

	expect(Server.prototype.buildVersion.call(server)).toBe(null);
	await writeFile(join(dir, 'index.html'), '<html></html>');
	expect(Server.prototype.buildVersion.call(server)).toMatch(/^\d+-13$/);
	await rm(dir, { recursive: true, force: true });
});

test("every game's console lists its games, inspects one and says its stats, and a game's own commands come first", () => {
	const said = [];
	const log = console.log;
	const game = {
		id: 'g1',
		name: 'Room',
		players: new Map([['p', {}]]),
		online: new Set(),
		toSaveState: () => ({ id: 'g1' }),
	};
	const server = { games: { g1: game }, statusReport: () => ({ games: 1 }) };
	const own = [];

	server.defaultCommand = Server.prototype.defaultCommand;
	console.log = (...args) => said.push(args);
	try {
		Server.prototype.command.call(server, 'games');
		Server.prototype.command.call(server, 'inspect g1');
		Server.prototype.command.call(server, 'stats');
		Server.prototype.command.call(server, 'games', (line, at) => own.push([line, at === server]));
	} finally {
		console.log = log;
	}

	expect(said[0][0]).toEqual([{ id: 'g1', name: 'Room', players: 1, here: 0, watchers: 0 }]);
	expect(said[1][0]).toContain('"id": "g1"');
	expect(said[2][0]).toEqual({ games: 1 });
	expect(said).toHaveLength(3);
	expect(own).toEqual([['games', true]]);
});

test('a server with table: true keeps one open table in being and names it at /table', async () => {
	const { createTable } = await import('./table.js');
	const quiet = { info() {}, debug() {}, warning() {}, error() {} };
	const server = new Server({
		port: 0,
		exit: false,
		logger: quiet,
		table: true,
		Game: createTable({ apply: state => state }),
	});

	await server.ready;
	// Asked of the router itself: the test page's Response isn't the one Bun serves
	const answer = await server._createDefaultRouter()(new Request('http://localhost/table'), server.httpServer);
	const { id } = await answer.json();

	expect(Object.keys(server.games)).toEqual([id]);
	expect(server.games[id].constructor.open).toBe(true);
	server.httpServer.stop(true);
});
