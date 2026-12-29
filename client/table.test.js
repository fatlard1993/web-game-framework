import { refuse } from '../core/actions.js';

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

	test("a change apply turns down isn't drawn and doesn't stop the page, now or when it's opened again", async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async url =>
			String(url).endsWith('/table') ? Response.json({ id: 't1' }) : Response.json({ id: 't1', players: [] }),
		);

		const strict = (state, op) => {
			if (op.by > 10) refuse('Too many points at once');

			return apply(state, op);
		};
		const table = await openTable({ apply: strict });

		table.change({ who: 'Waffles', by: 99 });
		table.change({ who: 'Waffles', by: 1 });
		expect(table.state).toEqual({ Waffles: 1 });
		// Still the server's to answer: it says why
		expect(table.pending).toBe(2);
		table.leave();

		const again = await openTable({ apply: strict });

		expect(again.state).toEqual({ Waffles: 1 });
		again.leave();
	});

	test('no table on the server is null', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Not Found', { status: 404 }));

		expect(await openTable({ apply })).toBe(null);
	});
});
