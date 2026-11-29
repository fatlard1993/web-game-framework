import { Notify, failureReason } from '@vanilla-bean/components';

import { joinGame } from './api.js';
import { href, pathsWith } from './paths.js';
import { seatOf } from './secrets.js';

/**
 * Joins a game and goes to play it: as the player this browser already is in it when it is one (their seat, kept by
 * joining), else as a new one named `name`. The seat, secret and name are kept for next time. A refusal is said beside
 * whatever was pressed, and the page stays.
 * @example await joinAndPlay(game.id, { name: 'Ada', body: { avatar: '🦊' } });
 * @param {string} gameId - The game
 * @param {object} [options] - Options
 * @param {string} [options.name] - The new player's name
 * @param {object} [options.body] - Anything else the join carries (an avatar, a team)
 * @param {string} [options.playUrl] - Where to go once in (default: the game's play screen)
 * @param {object} [options.paths] - The game's paths that differ from the framework's
 * @returns {Promise<object>} The join's result: its body is the player
 */
export const joinAndPlay = async (gameId, { name, body = {}, playUrl, paths } = {}) => {
	const joined = await joinGame(gameId, { body: { name, ...body, playerId: seatOf(gameId) } });

	if (joined.status !== 'success') {
		new Notify({ intent: 'danger', content: `Couldn't join the game: ${failureReason(joined)}` });

		return joined;
	}

	window.location.href = playUrl ?? href(pathsWith(paths).play, { gameId });

	return joined;
};
