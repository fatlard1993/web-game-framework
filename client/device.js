import { vibrate } from '@vanilla-bean/components/utils';

/**
 * Keeps the screen on while a game is open (a phone held as a controller dims and locks otherwise), taken again
 * whenever the page comes back into view, since the browser lets go of it when the page is hidden. Needs a secure page
 * (https or localhost); elsewhere it does nothing.
 * @example const release = stayAwake();
 * @returns {Function} release() to let the screen sleep again
 */
export const stayAwake = () => {
	let lock = null;
	let released = false;

	const take = async () => {
		if (released || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
		lock = await navigator.wakeLock.request('screen').catch(() => null);
	};
	const again = () => take();

	document.addEventListener('visibilitychange', again);
	take();

	return () => {
		released = true;
		document.removeEventListener('visibilitychange', again);
		lock?.release?.().catch(() => {});
		lock = null;
	};
};

/**
 * A player's own moment felt in the hand: the phone buzzes (where it can) and the screen flashes a color for a beat
 * @example nudge({ color: 'gold' }); // your turn
 * @param {object} [options] - Options
 * @param {number|number[]} [options.pattern] - How it buzzes, in ms (navigator.vibrate's pattern)
 * @param {string} [options.color] - A CSS color the screen flashes, or none
 */
export const nudge = ({ pattern = 60, color } = {}) => {
	vibrate(pattern);
	if (!color) return;

	const flash = document.createElement('div');

	Object.assign(flash.style, {
		position: 'fixed',
		inset: '0',
		background: color,
		opacity: '0.35',
		pointerEvents: 'none',
		zIndex: '2147483647',
		transition: 'opacity 0.4s ease-out',
	});
	document.body.append(flash);
	requestAnimationFrame(() => (flash.style.opacity = '0'));
	setTimeout(() => flash.remove(), 450);
};
