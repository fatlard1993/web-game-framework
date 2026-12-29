import { Notify, failureReason } from '@vanilla-bean/components';

import { getGame } from './api.js';
import gameContext from './gameContext.js';
import { href, paths } from './paths.js';
import { forgetSeat, seatOf } from './secrets.js';
import socket, { announce, onMessage } from './socket.js';

/**
 * Opens a game on this page, the way every game's Play view starts: as the player this browser joined as (kept by
 * joinGame), or to watch. The server is told at once (presence), sends this page its view of the game, and sends it
 * again whenever the game publishes; after a lost connection comes back, the page says where it is again and gets
 * the view anew. Messages about other games never reach `onUpdate`.
 * @example
 * const { leave } = await enterGame(gameId, {
 *   onState: view => draw(view),
 *   notMember: () => (window.location.hash = '#/'),
 * });
 * @param {string} gameId - The game
 * @param {object} [options] - Options
 * @param {Function} [options.onState] - (view, message) for each view of the game this page is sent (Game.viewFor)
 * @param {Function} [options.onUpdate] - (message) for the game's other broadcasts (presence, a custom update)
 * @param {Function} [options.notMember] - This browser isn't a player in it (and isn't watching): where to go instead
 * @param {Function} [options.gone] - The game doesn't exist (or was deleted while open); this browser's seat in it is
 * forgotten either way. Without one, a toast says so and the page goes `home`
 * @param {string} [options.home] - Where a gone game sends the page without a `gone` (default: the start screen)
 * @param {object} [options.owner] - The view that shows the game: when it's destroyed the page stops following the game,
 * and a view gone before the game arrived never starts
 * @param {Function} [options.failed] - (reason, result) the game couldn't be loaded (the server unreachable or
 * failing): not a sign it's gone. Without one, a danger toast says why
 * @param {boolean} [options.watch] - Watch it rather than play
 * @param {string} [options.playerId] - Who this browser is in it (default: the seat joining kept, seatOf(gameId))
 * @returns {Promise<{ game?: object, playerId?: string, leave: Function }>} The game as first fetched, who this page
 * is in it, and leave() to stop following it
 */
const enterGame = async (
	gameId,
	{
		onState,
		onUpdate,
		notMember,
		gone: onGone,
		home = href(paths.start),
		owner,
		failed,
		watch = false,
		playerId = seatOf(gameId),
	} = {},
) => {
	const nothing = { leave: () => {} };
	const gone = () => {
		forgetSeat(gameId);
		if (onGone) return onGone();
		new Notify({ intent: 'danger', content: 'That game is gone' });
		window.location.href = home;
	};
	const fetched = await getGame(gameId, { invalidateAfter: 0 });
	const { body: game, response } = fetched;

	// The view that asked was taken down while the game was on its way: nothing to show it on
	if (owner?.elem && !owner.elem.isConnected) return nothing;

	// Only the server saying so means the game is gone; an unreachable or failing server doesn't
	if (response?.status === 404) {
		gone();

		return nothing;
	}
	if (fetched.status === 'error' || !game) {
		const reason = failureReason(fetched) || 'No game came back';

		if (failed) failed(reason, fetched);
		else new Notify({ intent: 'danger', content: `Couldn't load the game: ${reason}` });

		return nothing;
	}
	if (!watch && !game.players?.some(({ id }) => id === playerId)) {
		notMember?.(game);

		return nothing;
	}

	Object.assign(gameContext, { gameId, playerId: watch ? '' : playerId, watch });

	const stopListening = onMessage(message => {
		if (message.gameId !== gameId) return;
		if (message.update === 'state') onState?.(message, message);
		else if (message.update === 'removedGame') gone();
		else onUpdate?.(message);
	});
	// Back from a lost connection: say where this page is again, and the view comes with the answer
	const reconnected = () => announce(true);

	socket.addEventListener('open', reconnected);
	announce(true);

	const leave = () => {
		stopListening();
		socket.removeEventListener('open', reconnected);
		if (gameContext.gameId !== gameId) return;
		Object.assign(gameContext, { gameId: '', playerId: '', watch: false });
		announce();
	};

	owner?.addCleanup?.(`enterGame:${gameId}`, leave);

	return { game, playerId: watch ? undefined : playerId, leave };
};

export default enterGame;
