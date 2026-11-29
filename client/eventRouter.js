import EventRouter from '../core/EventRouter.js';

// What the framework itself sends a page, handled by its own kits rather than a game's router
const FRAMEWORK_EVENTS = new Set([
	'state',
	'acted',
	'refused',
	'newGame',
	'removedGame',
	'addPlayer',
	'removePlayer',
	'presence',
]);
import { onMessage } from './socket.js';

/**
 * Create a client-side event router that listens to WebSocket messages
 *
 * Automatically routes incoming socket messages to registered handlers
 * based on the `update` field in the message.
 * @example
 * ```js
 * const router = createClientEventRouter({ gameId: 'abc123' });
 *
 * router.on('playerMoved', (data) => {
 *   console.log('Player moved:', data.playerId, data.position);
 * });
 *
 * router.on('player:*', (data, { eventName }) => {
 *   console.log('Player event:', eventName, data);
 * });
 * ```
 * In development an event that arrives with no handler is said once, and `events` (the game's own list, the one its
 * Game declares as `static events`) lets router.unhandled() name the declared events nothing handles yet: a test can
 * expect it empty.
 * @param {object} options - Router configuration
 * @param {string} [options.gameId] - Filter messages by game ID
 * @param {object} [options.context] - Context object (e.g., gameContext)
 * @param {object} [options.logger] - Optional logger
 * @param {string[]} [options.events] - The events the game broadcasts
 * @returns {EventRouter} Configured event router with socket listener
 */
export function createClientEventRouter({ gameId, context, logger, events } = {}) {
	const router = new EventRouter({ context, logger });
	const said = new Set();

	// Setup socket message listener
	const cleanup = onMessage(async data => {
		// Filter by game ID if provided
		// Every broadcast names its game in gameId; id is the player's on presence and removePlayer
		if (gameId && (data.gameId ?? data.id) !== gameId) {
			return;
		}

		// Extract event name from `update` field
		const eventName = data.update;
		if (!eventName) {
			logger?.warn?.('[EventRouter] Message missing "update" field', data);
			return;
		}

		if (
			process.env.NODE_ENV === 'development' &&
			!FRAMEWORK_EVENTS.has(eventName) &&
			!router._getMatchingHandlers(eventName).size &&
			!said.has(eventName)
		) {
			said.add(eventName);
			// eslint-disable-next-line no-console
			console.warn(`[EventRouter] "${eventName}" arrived with nothing to handle it`, data);
		}

		// Emit to router
		await router.emit(eventName, data, { raw: data });
	});

	/** @returns {string[]} The declared events nothing handles */
	router.unhandled = () => (events ?? []).filter(name => !router._getMatchingHandlers(name).size);

	// Store cleanup function on router
	router.destroy = () => {
		cleanup();
		router.removeAllListeners();
	};

	return router;
}

/**
 * Create validation middleware for common patterns
 * @param {object} options - Validation configuration
 * @param {boolean} [options.requirePlayerId] - Require playerId field
 * @param {boolean} [options.requirePosition] - Require position {x, y} field
 * @param {Array<string>} [options.requiredFields] - Additional required fields
 * @returns {Function} Middleware function
 */
export function createValidationMiddleware(options = {}) {
	return (data, context, next) => {
		// Check required fields
		if (options.requiredFields) {
			for (const field of options.requiredFields) {
				if (data[field] === undefined) {
					context.router.logger.warn?.(`[EventRouter] Missing required field: ${field}`, {
						event: context.eventName,
						data,
					});
					return false;
				}
			}
		}

		// Check playerId
		if (options.requirePlayerId && typeof data.playerId !== 'string') {
			context.router.logger.warn?.('[EventRouter] Invalid or missing playerId', { event: context.eventName, data });
			return false;
		}

		// Check position
		if (options.requirePosition) {
			const { position } = data;
			if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') {
				context.router.logger.warn?.('[EventRouter] Invalid or missing position', { event: context.eventName, data });
				return false;
			}
		}

		return next();
	};
}

/**
 * Create logging middleware
 * @param {object} options - Logging configuration
 * @param {Array<string>} [options.include] - Only log these events
 * @param {Array<string>} [options.exclude] - Don't log these events
 * @param {Function} [options.filter] - Custom filter function
 * @returns {Function} Middleware function
 */
export function createLoggingMiddleware(options = {}) {
	return (data, context, next) => {
		// Check filters
		if (options.include && !options.include.includes(context.eventName)) {
			return next();
		}

		if (options.exclude && options.exclude.includes(context.eventName)) {
			return next();
		}

		if (options.filter && !options.filter(context.eventName, data)) {
			return next();
		}

		// Log the event
		context.router.logger.log?.(`[Event] ${context.eventName}`, data);

		return next();
	};
}

export default createClientEventRouter;
