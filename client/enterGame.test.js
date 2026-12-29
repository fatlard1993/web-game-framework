import { screen } from '@testing-library/dom';

// enterGame loads the game socket; this one never connects
class QuietSocket extends EventTarget {
	readyState = 0;
	send() {}
	close() {}
}

describe("a game that can't be entered", () => {
	const RealSocket = globalThis.WebSocket;
	let enterGame;
	let fetchSpy;

	beforeAll(async () => {
		globalThis.WebSocket = QuietSocket;
		({ default: enterGame } = await import('./enterGame.js'));
	});

	afterAll(() => {
		globalThis.WebSocket = RealSocket;
	});

	afterEach(() => {
		fetchSpy?.mockRestore();
	});

	test("a failing server isn't a gone game, and without a failed handler a danger toast says why", async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({ error: 'The database is locked' }, { status: 500 }),
		);
		const gone = jest.fn();

		await enterGame('g500', { gone });

		expect(gone).not.toHaveBeenCalled();
		expect(await screen.findByText("Couldn't load the game: The database is locked")).toBeInTheDocument();
	});

	test("a gone game forgets this browser's seat, and without a gone handler says so and goes home", async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({ message: 'Game not found' }, { status: 404 }),
		);
		localStorage.setItem('wgf.seat.g-gone', 'p1');
		window.location.hash = '#/play/g-gone';

		await enterGame('g-gone', { home: '#/hub' });

		expect(localStorage.getItem('wgf.seat.g-gone')).toBe(null);
		expect(window.location.hash).toBe('#/hub');
		expect(await screen.findByText('That game is gone')).toBeInTheDocument();
	});

	test("a view on the page follows the game until it's destroyed, entered as the seat this browser kept", async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({ id: 'g-seat', players: [{ id: 'p9' }] }),
		);
		const owner = { elem: document.body.appendChild(document.createElement('div')), addCleanup: jest.fn() };

		localStorage.setItem('g-seat', 'p9');
		const entered = await enterGame('g-seat', { owner });

		expect(entered.playerId).toBe('p9');
		expect(owner.addCleanup).toHaveBeenCalledWith('enterGame:g-seat', entered.leave);
		entered.leave();
	});
});
