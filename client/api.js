import { GET, POST, DELETE } from '@vanilla-bean/components';
import gameContext from './gameContext.js';
import { forgetSeat, forgetSecret, keepName, keepSeat, keepSecret, secretOf } from './secrets.js';

/**
 * API helpers for game operations
 *
 * These assume a specific server route structure.
 * Customize or replace based on your server's API.
 */

const apiContext = {
	get gameId() {
		return gameContext.gameId;
	},
	get playerId() {
		return gameContext.playerId;
	},
};

export const getGames = async options => await GET('/games', { apiId: 'games', ...options });

export const getGame = async (id, options) =>
	await GET('/games/:id', { apiId: ['games', id], urlParameters: { id }, ...options });

export const createGame = async options => await POST('/games', { invalidates: ['games'], ...options });

// Joining keeps the seat and the secret the server gives the new player in this browser, and the name for next time;
// joining again as them sends the secret back
export const joinGame = async (id, options = {}) => {
	const rejoining = options.body?.playerId;
	const joined = await POST('/games/:id/join', {
		invalidates: ['games'],
		urlParameters: { id },
		...options,
		body: { ...options.body, ...(rejoining && { secret: secretOf(rejoining) }) },
	});

	keepSecret(joined.body?.id, joined.body?.secret);
	keepSeat(id, joined.body?.id);
	keepName(joined.body?.name);

	return joined;
};

// Whose exit is the one named (ExitDialog names it), else the page's own game and player
export const exitGame = async (options = {}) => {
	const { gameId, playerId } = options.urlParameters ?? apiContext;
	const left = await POST('/games/:gameId/:playerId/exit', {
		invalidates: ['games'],
		urlParameters: apiContext,
		...options,
		fetchOptions: {
			...options.fetchOptions,
			headers: {
				...options.fetchOptions?.headers,
				...(secretOf(playerId) && { 'x-player-secret': secretOf(playerId) }),
			},
		},
	});

	if (left.response?.ok) {
		forgetSecret(playerId);
		forgetSeat(gameId);
	}

	return left;
};

export const deleteGame = async (id, options) =>
	await DELETE('/games/:id', { invalidates: ['games'], urlParameters: { id }, ...options });
