import { afterEach, expect, test } from 'bun:test';

import { stayFresh } from './fresh.js';

const realFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = realFetch;
});

const serving = builds => {
	globalThis.fetch = async () => Response.json({ build: builds.shift() ?? 'b' });
};

test('the page reloads once a newer build is up, and waits while it is busy', async () => {
	const reloads = [];
	let busy = true;

	serving(['a', 'b', 'b']);

	const stop = stayFresh({ every: 10, isBusy: () => busy, reload: () => reloads.push(1) });

	await Bun.sleep(25);
	expect(reloads).toEqual([]);

	busy = false;
	await Bun.sleep(20);
	stop();
	expect(reloads.length).toBeGreaterThanOrEqual(1);
});

test('the same build never reloads, and no build to ask about is left alone', async () => {
	const reloads = [];

	globalThis.fetch = async () => new Response('Not Found', { status: 404 });

	const stop = stayFresh({ every: 5, reload: () => reloads.push(1) });

	await Bun.sleep(20);
	stop();
	expect(reloads).toEqual([]);
});
