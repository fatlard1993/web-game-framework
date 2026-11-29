import { requestMatch } from '@vanilla-bean/components/app';

import { ActionRefused } from '../actions.js';

/**
 * Basic game CRUD routes for web-game-framework
 *
 * Provides standard REST endpoints for game management:
 * - GET /games - List the games, a private one (made with `private: true`) only when ?include= names it
 * - GET /games/:id - Get game details
 * - POST /games - Create new game
 * - POST /games/:id/join - Join game
 * - POST /games/:gameId/:playerId/exit - Exit game
 * - DELETE /games/:id - Delete game
 * @param {object} options - Configuration options
 * @param {object} options.logger - Optional logger with info/error methods (defaults to console)
 * @param {string} [options.basePath] - Prefix for all routes (e.g. '/api')
 * @param {boolean} [options.deleteOnlyEmpty] - A game is deleted only when no one is in it (bots aside)
 * @returns {Function} Router middleware function
 * @example
 * import { Server } from '@vanilla-bean/web-game-framework';
 * import basicGameRoutes from '@vanilla-bean/web-game-framework/core/router/basicGameRoutes';
 *
 * const router = server => async request => {
 *   const response = await basicGameRoutes({ logger: myLogger })(request, server);
 *   if (response) return response;
 *   // ... handle other routes
 * };
 */
// A game made with `private: true` isn't listed to everyone: it's reached by its link
export const isPrivate = game => Boolean(game.options?.private);

export default function basicGameRoutes(options = {}) {
	const logger = options.logger || console;
	const basePath = options.basePath || '';

	const readBody = request => request.json().catch(() => undefined);
	const malformedBody = () => Response.json({ error: 'Malformed JSON body' }, { status: 400 });

	return async (request, server) => {
		let match;

		// GET /games - List all games
		match = requestMatch('GET', `${basePath}/games`, request);
		if (match) {
			// The private games a page names: the ones it was given the link to, or holds a seat in
			const include = new Set((new URL(request.url).searchParams.get('include') ?? '').split(',').filter(Boolean));
			const games = Object.values(server.games).filter(game => game && (!isPrivate(game) || include.has(game.id)));

			return Response.json(games.map(game => game.toClient()));
		}

		// GET /games/:gameId - Get game details
		match = requestMatch('GET', `${basePath}/games/:gameId`, request);
		if (match) {
			const game = server.games[match.gameId];
			if (!game) {
				return Response.json({ message: 'Game not found' }, { status: 404 });
			}
			return Response.json(game.toClient());
		}

		// POST /games - Create new game
		match = requestMatch('POST', `${basePath}/games`, request);
		if (match) {
			const body = await readBody(request);
			if (body === undefined) return malformedBody();
			if (!body || typeof body !== 'object' || Array.isArray(body))
				return Response.json({ message: 'A game is made from an object of its options' }, { status: 400 });

			// Only the game's own options: never a save to build it from, nor what the server alone hands a game
			const { saveState, server: _server, logger: _logger, ...options } = body;

			try {
				const game = server.createGame(options);

				logger.info('Game created', { gameId: game.id, name: game.name });

				server.socketBroadcast({ update: 'newGame', game: game.toClient() });

				return Response.json(game.toClient(), { status: 201 });
			} catch (error) {
				// A game turning its options down (refuse() in its constructor) is the asker's to fix
				if (error instanceof ActionRefused) return Response.json({ message: error.message }, { status: 400 });
				logger.error('Failed to create game', { error: error.message });
				return Response.json({ message: 'Failed to create game', error: error.message }, { status: 500 });
			}
		}

		// POST /games/:gameId/join - Join game
		match = requestMatch('POST', `${basePath}/games/:gameId/join`, request);
		if (match) {
			const game = server.games[match.gameId];
			if (!game) {
				return Response.json({ message: 'Game not found' }, { status: 404 });
			}

			const body = await readBody(request);
			if (body === undefined) return malformedBody();

			try {
				const { playerId, name, secret } = body;

				// Joining again as who they were takes their secret: a page that knows only an id can't take over a player
				if (playerId && game.players.has(playerId)) {
					if (!game.isPlayersSecret(playerId, secret ?? request.headers.get('x-player-secret') ?? undefined))
						return Response.json({ message: 'That is not your player' }, { status: 403 });
					game.onPlayerRejoined?.(game.players.get(playerId));

					return Response.json({ ...game.players.get(playerId), secret: game.secrets.get(playerId) }, { status: 200 });
				}

				const newPlayer = game.addPlayer(name);
				logger.info('Player joined', { gameId: game.id, playerId: newPlayer.id, name: newPlayer.name });

				// The new player's secret goes to their page alone, here; it's what speaks for them from then on
				return Response.json({ ...newPlayer, secret: game.secrets.get(newPlayer.id) }, { status: 201 });
			} catch (error) {
				logger.error('Failed to join game', { gameId: match.gameId, error: error.message });
				return Response.json({ message: 'Failed to join game', error: error.message }, { status: 500 });
			}
		}

		// POST /games/:gameId/:playerId/exit - Exit game
		match = requestMatch('POST', `${basePath}/games/:gameId/:playerId/exit`, request);
		if (match) {
			const { gameId, playerId } = match;
			const game = server.games[gameId];

			if (!game) {
				return Response.json({ message: 'Game not found' }, { status: 404 });
			}

			if (!game.players.has(playerId)) {
				return Response.json({ message: 'Player not in game' }, { status: 404 });
			}
			if (!game.isPlayersSecret(playerId, request.headers.get('x-player-secret') ?? undefined))
				return Response.json({ message: 'That is not your player' }, { status: 403 });

			try {
				const removedPlayerId = game.removePlayer(playerId);
				logger.info('Player exited game', { gameId, playerId: removedPlayerId });
				return Response.json({ id: removedPlayerId }, { status: 200 });
			} catch (error) {
				logger.error('Failed to exit game', { gameId, playerId, error: error.message });
				return Response.json({ message: 'Failed to exit game', error: error.message }, { status: 500 });
			}
		}

		// DELETE /games/:gameId - Delete game
		match = requestMatch('DELETE', `${basePath}/games/:gameId`, request);
		if (match) {
			const game = server.games[match.gameId];
			if (!game) {
				return Response.json({ message: 'Game not found' }, { status: 404 });
			}

			if (options.deleteOnlyEmpty && (game.people?.().length ?? 0) > 0)
				return Response.json({ message: 'Someone is still in that game' }, { status: 409 });

			server.removeGame(match.gameId);
			logger.info('Game deleted', { gameId: match.gameId });

			return new Response(null, { status: 204 });
		}

		return null; // No match, let other routes handle it
	};
}
