class QuietSocket extends EventTarget {
	readyState = 0;
	send() {}
	close() {}
}

describe('the lobby, kept current', () => {
	const RealSocket = globalThis.WebSocket;
	let watchGames;
	let randomName;
	let fetchSpy;

	beforeAll(async () => {
		globalThis.WebSocket = QuietSocket;
		({ watchGames, randomName } = await import('./lobby.js'));
	});

	afterAll(() => {
		globalThis.WebSocket = RealSocket;
	});

	beforeEach(() => localStorage.clear());
	afterEach(() => fetchSpy?.mockRestore());

	test('loads, then lists the games with the seat this browser has, asking for its private ones too', async () => {
		const asked = [];

		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async url => {
			asked.push(String(url));

			return Response.json([
				{ id: 'g1', players: [{ id: 'p1' }] },
				{ id: 'g2', players: [] },
			]);
		});
		localStorage.setItem('wgf.seat.g1', 'p1');
		localStorage.setItem('wgf.seat.gone', 'p0');

		const heard = [];
		const stop = watchGames(change => heard.push(change));

		await Bun.sleep(20);
		stop();

		expect(heard[0].loading).toBe(true);
		expect(heard.at(-1).games.map(({ id, seat }) => [id, seat])).toEqual([
			['g1', 'p1'],
			['g2', undefined],
		]);
		expect(asked[0]).toContain('include=');
		expect(decodeURIComponent(asked[0])).toContain('g1');
	});

	test('a change heard while the list is on its way asks again, rather than sharing the answer from before it', async () => {
		const answers = [];

		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
			() => new Promise(resolve => answers.push(games => resolve(Response.json(games)))),
		);

		const heard = [];
		const stop = watchGames(({ games, loading }) => loading || heard.push(games.map(({ id }) => id)));
		const again = watchGames(({ games, loading }) => loading || heard.push(games.map(({ id }) => id)));

		await Bun.sleep(5);
		expect(answers).toHaveLength(2);
		answers[0]([{ id: 'g1' }]);
		answers[1]([{ id: 'g1' }, { id: 'g2' }]);
		await Bun.sleep(5);
		stop();
		again();

		expect(heard).toEqual([['g1'], ['g1', 'g2']]);
	});

	test('a failure comes with retry', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({ error: 'down' }, { status: 500 }),
		);

		const heard = [];
		const stop = watchGames(change => heard.push(change));

		await Bun.sleep(20);
		stop();

		expect(heard.at(-1).failed.status).toBe('error');
		expect(typeof heard.at(-1).retry).toBe('function');
	});

	test('a random name is an animal and its emoji', () => {
		expect(randomName()).toMatch(/^[A-Z][a-z]+ \S+$/u);
	});
});
