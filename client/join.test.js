import { screen } from '@testing-library/dom';

import { joinAndPlay } from './join.js';

describe('joinAndPlay', () => {
	let fetchSpy;

	beforeEach(() => localStorage.clear());
	afterEach(() => fetchSpy?.mockRestore());

	test("joins as this browser's seat when it has one, keeps the new seat and goes to play", async () => {
		const sent = [];

		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
			sent.push(JSON.parse(init.body));

			return Response.json({ id: 'p2', name: 'Ada', secret: 's2' });
		});
		localStorage.setItem('wgf.seat.g1', 'p1');

		await joinAndPlay('g1', { name: 'Ada', body: { avatar: 'fox' } });

		expect(sent[0]).toMatchObject({ name: 'Ada', avatar: 'fox', playerId: 'p1' });
		expect(localStorage.getItem('wgf.seat.g1')).toBe('p2');
		expect(localStorage.getItem('wgf.name')).toBe('Ada');
		expect(window.location.hash).toBe('#/play/g1');
	});

	test('a refused join says why and stays', async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({ error: 'The game is full' }, { status: 409 }),
		);
		window.location.hash = '#/hub';

		await joinAndPlay('g2', { name: 'Ada' });

		expect(await screen.findByText("Couldn't join the game: The game is full")).toBeInTheDocument();
		expect(window.location.hash).toBe('#/hub');
	});
});
