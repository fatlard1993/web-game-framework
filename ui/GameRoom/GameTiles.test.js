import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';

import GameTiles from './GameTiles.js';

describe('GameTiles', () => {
	let tiles;
	let fetchSpy;

	beforeEach(() => localStorage.clear());
	afterEach(() => {
		tiles?.destroy();
		fetchSpy?.mockRestore();
	});

	const games = [
		{ id: 'g1', name: 'Mine', seat: 'p1', players: [{ id: 'p1', name: 'Ada', online: true }] },
		{ id: 'g2', name: 'Theirs', players: [{ id: 'p2', name: 'Bo', avatar: '🦊', online: false }] },
	];

	test("each game is a tile: its players, here or away, Play for this browser's seat and Join for the rest", () => {
		tiles = new GameTiles({ games, appendTo: document.body });

		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument();
		expect(screen.getByText('🦊 Bo').classList.contains('away')).toBe(true);
	});

	test('joining needs no form: the player takes the name they had last and goes to play', async () => {
		const sent = [];

		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
			sent.push(JSON.parse(init.body));

			return Response.json({ id: 'p3', name: 'Grace' });
		});
		localStorage.setItem('wgf.name', 'Grace');
		tiles = new GameTiles({ games, appendTo: document.body });

		await userEvent.click(screen.getByRole('button', { name: 'Join' }));

		await waitFor(() => expect(window.location.hash).toBe('#/play/g2'));
		expect(sent[0].name).toBe('Grace');
	});

	test("a tile bins its game only on a second press, and draws content of the game's own", async () => {
		fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 204 }));
		tiles = new GameTiles({ games, tile: game => game.id === 'g1' && 'round 3', appendTo: document.body });

		const [bin] = screen.getAllByRole('button', { name: 'Bin it' });

		await userEvent.click(bin);
		expect(fetchSpy).not.toHaveBeenCalled();
		await userEvent.click(bin);
		expect(fetchSpy.mock.calls[0][1].method).toBe('DELETE');
		expect(screen.getByText('round 3')).toBeInTheDocument();
	});

	test('no games says so', () => {
		tiles = new GameTiles({ games: [], appendTo: document.body });

		expect(screen.getByText('No games yet')).toBeInTheDocument();
	});
});
