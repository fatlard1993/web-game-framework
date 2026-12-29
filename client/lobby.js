import { getGames } from './api.js';
import { seatOf, seatedGames } from './secrets.js';
import { onMessage } from './socket.js';

// What changes the list of games: a game made or gone, a player in or out, someone here or not
const CHANGES = new Set(['newGame', 'removedGame', 'addPlayer', 'removePlayer', 'presence']);

const ANIMALS = [
	['Fox', '🦊'],
	['Frog', '🐸'],
	['Owl', '🦉'],
	['Panda', '🐼'],
	['Tiger', '🐯'],
	['Otter', '🦦'],
	['Koala', '🐨'],
	['Penguin', '🐧'],
	['Octopus', '🐙'],
	['Unicorn', '🦄'],
	['Turtle', '🐢'],
	['Hedgehog', '🦔'],
];

/**
 * A name for a player who joins without typing one: an animal and its emoji
 * @returns {string} Like 'Otter 🦦'
 */
export const randomName = () => {
	const [name, emoji] = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];

	return `${name} ${emoji}`;
};

/**
 * The lobby's list of games, kept current, for any way of drawing it: `onChange({ games, loading, failed, retry })` hears
 * it loading, each new list (and whenever a game is made or gone, or a player comes or goes), or a failure with retry().
 * Each game carries `seat`, the player this browser is in it, if any. The private games this browser holds a seat in
 * are listed beside everyone's.
 * @example const stop = watchGames(({ games, failed, retry }) => draw(games));
 * @param {Function} onChange - Hears the list
 * @param {object} [options] - Options
 * @param {Function|string[]} [options.include] - Private games to list too (default: the ones this browser sits in)
 * @returns {Function} stop() to stop following it
 */
export const watchGames = (onChange, { include = seatedGames } = {}) => {
	let stopped = false;
	let asking = 0;

	const load = async () => {
		const asked = ++asking;
		const ids = typeof include === 'function' ? include() : include;
		const games = await getGames({
			// Not the answer to a request already on its way, which may be from before the change
			cache: false,
			...(ids.length && { searchParameters: { include: ids.join(',') } }),
		});

		// Only the newest answer counts, and none once stopped
		if (stopped || asked !== asking) return;
		if (games.status === 'error') return onChange({ games: [], loading: false, failed: games, retry: load });

		const seated = game => {
			const seat = seatOf(game.id);

			return seat && game.players?.some(({ id }) => id === seat) ? seat : undefined;
		};

		onChange({
			games: games.body.map(game => ({ ...game, seat: seated(game) })),
			loading: false,
			failed: null,
			retry: load,
		});
	};
	const stopListening = onMessage(message => CHANGES.has(message.update) && load());

	onChange({ games: [], loading: true, failed: null, retry: load });
	load();

	return () => {
		stopped = true;
		stopListening();
	};
};
