import { afterAll, beforeAll, expect, jest, test } from 'bun:test';

// A WebSocket that records each one made, opened and closed by the test
class FakeSocket extends EventTarget {
	static made = [];
	readyState = 0;

	constructor(url) {
		super();
		this.url = url;
		FakeSocket.made.push(this);
	}

	open() {
		this.readyState = 1;
		this.dispatchEvent(new Event('open'));
	}

	drop() {
		this.readyState = 3;
		this.dispatchEvent(new Event('close'));
	}

	send() {}
	close() {}
}

Object.assign(FakeSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });

let socket;
let announce;
const RealSocket = globalThis.WebSocket;

beforeAll(async () => {
	globalThis.WebSocket = FakeSocket;
	jest.spyOn(console, 'log').mockImplementation(() => {});
	jest.spyOn(console, 'error').mockImplementation(() => {});
	jest.useFakeTimers();
	// A socket of its own, made with FakeSocket, whichever test file loaded socket.js first
	// eslint-disable-next-line import/no-unresolved
	({ default: socket, announce } = await import('./socket.js?fresh'));
});

afterAll(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
	globalThis.WebSocket = RealSocket;
});

const latest = () => FakeSocket.made.at(-1);

test('a lost connection keeps being retried, backing off, and listeners carry over to each new socket', () => {
	const heard = [];

	socket.addEventListener('message', event => heard.push(event.data));
	latest().open();

	for (let attempt = 0; attempt < 6; attempt++) {
		const before = FakeSocket.made.length;

		latest().drop();
		jest.advanceTimersByTime(10_000);
		expect(FakeSocket.made.length).toBe(before + 1);
	}

	latest().open();
	latest().dispatchEvent(Object.assign(new Event('message'), { data: 'hello' }));

	expect(heard).toEqual(['hello']);
});

test("the connection's notices go to the corner stack: nothing on screen caused them", () => {
	latest().open();
	latest().drop();

	const lost = [...document.querySelectorAll('.stacked')].find(elem => elem.textContent.includes('Connection lost'));

	expect(lost).toBeDefined();
});

test('a page off its game says so once, naming the game it left', async () => {
	const { default: gameContext } = await import('./gameContext.js');
	const sent = [];

	latest().drop();
	jest.advanceTimersByTime(10_000);
	latest().send = data => sent.push(JSON.parse(data));
	latest().open();

	Object.assign(gameContext, { gameId: 'g1', playerId: 'p1', watch: false });
	announce(true);
	Object.assign(gameContext, { gameId: '', playerId: '' });
	announce();
	announce();

	expect(sent.map(({ gameId, left }) => gameId ?? { left })).toEqual(['g1', { left: 'g1' }]);
});

// Last, and of this file's own connection: one another test file left closed comes back at the same event
test('the page coming back into view reconnects at once, without waiting out the backoff', () => {
	for (let attempt = 0; attempt < 5; attempt++) {
		latest().drop();
		jest.advanceTimersByTime(10_000);
	}

	latest().drop();

	expect(socket.readyState).toBe(FakeSocket.CLOSED);
	document.dispatchEvent(new Event('visibilitychange'));
	expect(socket.readyState).toBe(FakeSocket.CONNECTING);
});
