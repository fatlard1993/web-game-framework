// What every game says of itself to whatever watches it (web-game-mother-hub), the same on each: defined here once, so
// a watcher's tests check what it reads against what a game sends.

/** Where every game says how it's doing */
export const STATUS_PATH = '/.well-known/web-game';

/** Which build of its page a game serves, for a page left open to tell a newer one went up (client stayFresh) */
export const BUILD_PATH = '/.well-known/web-game-build';

/**
 * @typedef {object} WebGameRoom
 * @property {string} id - The game's id
 * @property {string} name - Its name
 * @property {number} players - How many players it has
 * @property {string|null} watch - The page's address of the screen that watches it, like '#/watch/abc', or null for a
 *   game without one
 */

/**
 * @typedef {object} WebGameStatus
 * @property {number} connections - Pages connected now
 * @property {number} games - Games going, private ones counted
 * @property {number} players - Players in them
 * @property {number} uptime - Seconds the server has run
 * @property {number} memory - Its resident memory, in bytes
 * @property {Array<{ label: string, value: * }>} metrics - The game's own numbers worth watching
 * @property {WebGameRoom[]} rooms - The games anyone can see listed, each with where to watch it
 */

/** @type {WebGameStatus} What a game's status looks like, for a watcher's tests */
export const sampleStatus = Object.freeze({
	connections: 3,
	games: 2,
	players: 4,
	uptime: 3600,
	memory: 52_428_800,
	metrics: [{ label: 'Rounds played', value: 12 }],
	rooms: [{ id: 'abc', name: 'Everyone', players: 3, watch: '#/watch/abc' }],
});

/**
 * Whether something is a game's status, in the shape above: what a watcher checks before reading one
 * @param {*} status - What came back from STATUS_PATH
 * @returns {boolean} Whether it is one
 */
export const isStatus = status =>
	Boolean(status) &&
	['connections', 'games', 'players', 'uptime', 'memory'].every(key => Number.isFinite(status[key])) &&
	Array.isArray(status.metrics) &&
	Array.isArray(status.rooms) &&
	status.rooms.every(
		room =>
			typeof room?.id === 'string' &&
			typeof room.name === 'string' &&
			Number.isFinite(room.players) &&
			(room.watch === null || typeof room.watch === 'string'),
	);
