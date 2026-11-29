class QuietSocket extends EventTarget {
	readyState = 0;
	send() {}
	close() {}
}

describe('a TV following a game', () => {
	const RealSocket = globalThis.WebSocket;
	let followGame;
	let fetchSpy;

	beforeAll(async () => {
		globalThis.WebSocket = QuietSocket;
		({ followGame } = await import('./watching.js'));
	});

	afterAll(() => {
		globalThis.WebSocket = RealSocket;
	});

	afterEach(() => fetchSpy?.mockRestore());

	test('shows the game it picks from the list', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async url =>
			String(url).includes('/games/')
				? Response.json({ id: 'final', players: [] })
				: Response.json([
						{ id: 'warmup', players: [], state: {} },
						{ id: 'final', players: [], state: { final: true } },
					]),
		);

		const switched = [];
		const stop = followGame(games => games.find(game => game.state?.final), {
			onSwitch: game => switched.push(game?.id ?? null),
		});

		await Bun.sleep(30);
		stop();

		expect(switched).toEqual(['final']);
		expect(fetchSpy.mock.calls.some(([url]) => String(url).endsWith('/games/final'))).toBe(true);
	});
});
