import { nudge, stayAwake } from './device.js';

test('the screen is kept on, taken again when the page comes back, and let go on release', async () => {
	const taken = [];
	let released = 0;

	Object.defineProperty(navigator, 'wakeLock', {
		configurable: true,
		value: { request: async kind => (taken.push(kind), { release: async () => released++ }) },
	});

	const release = stayAwake();

	await Bun.sleep(0);
	document.dispatchEvent(new Event('visibilitychange'));
	await Bun.sleep(0);
	release();
	document.dispatchEvent(new Event('visibilitychange'));
	await Bun.sleep(0);

	expect(taken).toEqual(['screen', 'screen']);
	expect(released).toBe(1);
	delete navigator.wakeLock;
});

test('a nudge buzzes and flashes the screen for a beat', async () => {
	const buzzed = [];

	navigator.vibrate = pattern => buzzed.push(pattern);
	nudge({ pattern: [20, 40], color: 'gold' });

	expect(buzzed).toEqual([[20, 40]]);
	expect(document.body.lastElementChild.style.background).toBe('gold');
	await Bun.sleep(500);
	expect(document.body.lastElementChild?.style.background).not.toBe('gold');
});
