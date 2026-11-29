class QuietSocket extends EventTarget {
	readyState = 0;
	send() {}
	close() {}
}

describe('an open table on the page', () => {
	const RealSocket = globalThis.WebSocket;
	let openTable;
	let fetchSpy;

	beforeAll(async () => {
		globalThis.WebSocket = QuietSocket;
		({ openTable } = await import('./table.js'));
	});

	afterAll(() => {
		globalThis.WebSocket = RealSocket;
	});

	beforeEach(() => localStorage.clear());
	afterEach(() => fetchSpy?.mockRestore());

	const apply = (state, op) => ({ ...state, [op.who]: (state[op.who] ?? 0) + op.by });

	test('a change shows at once, and one with no answer is kept in this browser to send again', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async url =>
			String(url).endsWith('/table') ? Response.json({ id: 't1' }) : Response.json({ id: 't1', players: [] }),
		);

		const seen = [];
		const table = await openTable({ apply, onState: state => seen.push(state) });

		table.change({ who: 'Ana', by: 2 });

		expect(seen.at(-1)).toEqual({ Ana: 2 });
		expect(table.pending).toBe(1);
		expect(JSON.parse(localStorage.getItem('wgf.table.pending'))).toEqual([{ id: 1, op: { who: 'Ana', by: 2 } }]);
		table.leave();
	});

	test('no table on the server is null', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Not Found', { status: 404 }));

		expect(await openTable({ apply })).toBe(null);
	});
});
