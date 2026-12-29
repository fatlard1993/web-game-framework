import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { afterAll, expect, test } from 'bun:test';

import Game from './Game.js';
import Server from './Server.js';

const dirs = [];
const quiet = { info() {}, debug() {}, warning() {}, error() {} };

afterAll(async () => {
	for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

const recordingServer = () => {
	const written = [];
	const server = {
		games: {},
		socketBroadcast() {},
		database: { collections: { games: { set: record => written.push(record), create() {}, delete() {} } } },
	};

	return { server, written };
};

test("a loop's error is logged and the loop carries on", async () => {
	const { server } = recordingServer();
	const errors = [];
	const game = new Game({ server, logger: { ...quiet, error: (...args) => errors.push(args) } });
	let ticks = 0;
	let disposed = false;

	game.onDispose = () => (disposed = true);

	game.every(5, () => {
		ticks++;
		throw new Error('boom');
	});
	for (let waited = 0; ticks < 2 && waited < 1000; waited += 5) await Bun.sleep(5);
	game.dispose();
	expect(ticks).toBeGreaterThan(1);
	expect(errors.length).toBe(ticks);
	expect(disposed).toBe(true);
});

test('requests about games wait for the saved games to load, and a removed game is gone from the database', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'wgf-life-'));

	dirs.push(dir);
	await Bun.write(join(dir, 'games.json'), JSON.stringify({ games: { g1: { id: 'g1', name: 'Saved', players: [] } } }));

	// Responses the server makes are Bun's own, not the test DOM's
	const DomResponse = globalThis.Response;

	globalThis.Response = (await Bun.fetch('data:,')).constructor;

	const nodeEnv = process.env.NODE_ENV;

	process.env.NODE_ENV = 'production';

	const server = new Server({
		exit: false,
		port: 0,
		Game,
		database: join(dir, 'games.json'),
		logger: quiet,
		router: running => request =>
			new URL(request.url).pathname === '/count' ? Response.json(Object.keys(running.games).length) : undefined,
	});

	await server.ready;
	expect(await (await Bun.fetch(`http://127.0.0.1:${server.port}/count`)).json()).toBe(1);

	expect(server.removeGame('g1')).toBe(true);
	expect(server.games.g1).toBeUndefined();
	await server.flush();
	expect(JSON.parse(await Bun.file(join(dir, 'games.json')).text()).games.g1).toBeUndefined();
	expect(server.removeGame('g1')).toBe(false);
	server.httpServer.stop(true);
	globalThis.Response = DomResponse;
	process.env.NODE_ENV = nodeEnv;
});

test('a delay that throws is logged and the game carries on', async () => {
	const { server } = recordingServer();
	const errors = [];
	const game = new Game({ server, logger: { ...quiet, error: message => errors.push(message) } });

	game.after(1, () => {
		throw new Error('fuse');
	});
	await Bun.sleep(10);
	game.dispose();

	expect(errors).toEqual(['A delayed step failed']);
});
