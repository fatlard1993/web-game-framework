/* eslint-disable no-console */
import { Notify } from '@vanilla-bean/components';
import { connectSocket } from '@vanilla-bean/components/utils';

import gameContext from './gameContext.js';
import { secretOf } from './secrets.js';

/**
 * WebSocket wrapper with automatic reconnection and listener management
 *
 * Features:
 * - Reconnection for as long as the page is open, backing off to every 10s, and at once when it's back in view
 * - One notice when the connection is lost, and one when it's restored
 * - Message listener tracking (survives reconnections)
 * @example
 * ```js
 * import socket, { onMessage } from '@vanilla-bean/web-game-framework/client/socket';
 *
 * const cleanup = onMessage(data => {
 *   console.log('Received:', data);
 * });
 *
 * // Later: cleanup() to remove listener
 * ```
 */

let lost = null;

const notify = options => {
	if (typeof Notify === 'undefined') return;

	// Nothing on screen caused it, so it goes to the corner stack, not beside whatever was pressed last
	return new Notify({ anchor: false, ...options });
};

const socket = connectSocket('/ws', {
	onLost: () => {
		lost = notify({ intent: 'warning', content: 'Connection lost. Reconnecting...', timeout: 0 });
	},
	onRestored: () => {
		if (lost?.elem?.isConnected) lost.destroy();
		lost = null;
		notify({ intent: 'success', content: 'Connection restored.', timeout: 2000 });
	},
});

// The page says which game and player it's open on, so the server knows who is here: when it connects, as soon as it
// has a game and player, and now and then after (a reconnect is a connection like any other)
const PRESENCE_CHECK_MS = 2000;
const PRESENCE_AGAIN_MS = 30_000;
let announced = '';
let announcedAt = 0;

/**
 * Tells the server which game this page is on, as which player (with their secret) or watching: at once when it
 * changes, and again now and then; and once, that the page left the game it was on. enterGame calls it the moment the
 * page has a game, and as it leaves.
 * @param {boolean} [now] - Say it even if it was said lately
 */
export const announce = (now = false) => {
	const { gameId, playerId, watch } = gameContext;
	const which = gameId && (playerId || watch) ? `${gameId}\n${watch ? '' : playerId}` : '';

	if (socket.readyState !== WebSocket.OPEN) return;
	if (!which) {
		if (announced) socket.send(JSON.stringify({ type: 'presence', left: announced.split('\n')[0] }));
		announced = '';

		return;
	}
	if (!now && which === announced && Date.now() - announcedAt < PRESENCE_AGAIN_MS) return;
	socket.send(
		JSON.stringify(
			watch
				? { type: 'presence', gameId, watch: true }
				: { type: 'presence', gameId, playerId, secret: secretOf(playerId) },
		),
	);
	announced = which;
	announcedAt = Date.now();
};

socket.addEventListener('open', () => {
	announced = '';
	announce();
});
if (typeof setInterval === 'function') setInterval(announce, PRESENCE_CHECK_MS);

socket.addEventListener('error', error => console.error('WebSocket error:', error));
socket.addEventListener('close', event => console.error('WebSocket closed:', event));

/**
 * Register a message listener
 * @param {Function} callback - Called with parsed JSON data
 * @returns {Function} Cleanup function to remove listener
 */
export const onMessage = callback => {
	const listener = event => {
		try {
			callback(JSON.parse(event.data));
		} catch (error) {
			if (process.env.NODE_ENV === 'development') {
				console.error('Error handling message:', error, event);
			}
		}
	};

	socket.addEventListener('message', listener);

	return () => socket.removeEventListener('message', listener);
};

/**
 * Socket wrapper with getters for current socket instance
 * This ensures code always references the latest socket after reconnection
 */
export default {
	get readyState() {
		return socket.readyState;
	},
	get CONNECTING() {
		return WebSocket.CONNECTING;
	},
	get OPEN() {
		return WebSocket.OPEN;
	},
	get CLOSING() {
		return WebSocket.CLOSING;
	},
	get CLOSED() {
		return WebSocket.CLOSED;
	},
	addEventListener: socket.addEventListener,
	removeEventListener: socket.removeEventListener,
	send: socket.send,
	close: socket.close,
};
