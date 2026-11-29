/**
 * Client-side modules
 */
export { default as socket, onMessage, announce } from './socket.js';
export { act } from './actions.js';
export { default as enterGame } from './enterGame.js';
export { joinAndPlay } from './join.js';
export { watchGames, randomName } from './lobby.js';
export { watchAll, followGame } from './watching.js';
export { openTable } from './table.js';
export { createInput, isTouch, inputBlocked } from './input.js';
export { stayAwake, nudge } from './device.js';
export { createSound } from './sound.js';
export { joinUrl } from './joinUrl.js';
export { seatOf, keepSeat, forgetSeat, seatedGames, lastName, keepName } from './secrets.js';
export { stayFresh } from './fresh.js';
export { paths, href, pathsWith } from './paths.js';
export { default as gameContext } from './gameContext.js';
export * from './api.js';
export {
	default as createClientEventRouter,
	createValidationMiddleware,
	createLoggingMiddleware,
} from './eventRouter.js';
