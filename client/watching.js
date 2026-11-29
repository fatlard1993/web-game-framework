import enterGame from './enterGame.js';
import { watchGames } from './lobby.js';
import socket, { onMessage } from './socket.js';

/**
 * Watches several games at once on this page (a TV showing every table): each sends its view as it changes, and after
 * a lost connection comes back the page says what it watches again.
 * @example const stop = watchAll(['g1', 'g2'], { onState: (gameId, view) => draw(gameId, view) });
 * @param {string[]} gameIds - The games
 * @param {object} [options] - Options
 * @param {Function} [options.onState] - (gameId, view) for each view of a game
 * @param {Function} [options.onUpdate] - (gameId, message) for each game's other broadcasts
 * @returns {Function} stop() to stop watching them
 */
export const watchAll = (gameIds, { onState, onUpdate } = {}) => {
	const watched = new Set(gameIds);
	const say = () =>
		socket.readyState === socket.OPEN &&
		socket.send(JSON.stringify({ type: 'presence', watch: true, gameIds: [...watched] }));
	const stopListening = onMessage(message => {
		if (!watched.has(message.gameId)) return;
		if (message.update === 'state') onState?.(message.gameId, message);
		else onUpdate?.(message.gameId, message);
	});

	socket.addEventListener('open', say);
	say();

	return () => {
		stopListening();
		socket.removeEventListener('open', say);
		watched.clear();
		say();
	};
};

/**
 * Keeps a TV on whichever game `pick(games)` chooses from the list (a tournament first, then a battle): it watches that
 * game, and moves on to the next pick when the game ends or a better one starts. `onSwitch(game)` hears each change, with
 * null when there's nothing to show.
 * @example followGame(games => games.find(game => game.state?.phase === 'final') ?? games[0], { onState: draw });
 * @param {Function} pick - (games) => the game to show, or nothing
 * @param {object} [options] - Options
 * @param {Function} [options.onState] - (view) for each view of the game being shown
 * @param {Function} [options.onSwitch] - (game or null) when what's shown changes
 * @returns {Function} stop() to stop following
 */
export const followGame = (pick, { onState, onSwitch } = {}) => {
	let showing = null;
	let leave = () => {};
	let stopped = false;

	const show = async game => {
		if ((game?.id ?? null) === showing) return;
		showing = game?.id ?? null;
		leave();
		leave = () => {};
		onSwitch?.(game ?? null);
		if (!game) return;

		const entered = await enterGame(game.id, { watch: true, onState, gone: () => {} });

		if (stopped || showing !== game.id) return entered.leave();
		leave = entered.leave;
	};
	const stopWatching = watchGames(({ games, loading, failed }) => !loading && !failed && show(pick(games)));

	return () => {
		stopped = true;
		stopWatching();
		leave();
	};
};
