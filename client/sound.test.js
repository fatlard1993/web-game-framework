import { afterEach, beforeEach, expect, test } from 'bun:test';

import { createSound } from './sound.js';

let sound;
const played = [];

beforeEach(() => {
	localStorage.clear();
	played.length = 0;
	globalThis.Audio = class {
		constructor(src) {
			this.src = src;
			this.volume = 1;
		}

		play() {
			played.push({ src: this.src, volume: this.volume });

			return Promise.resolve();
		}

		pause() {}
	};
});
afterEach(() => sound?.destroy());

test('an effect waits for the first tap, then plays; overlapping plays come from a pool', () => {
	sound = createSound({ effects: { coin: 'coin.mp3' } });
	sound.play('coin');
	expect(played).toHaveLength(0);
	window.dispatchEvent(new Event('pointerdown'));
	expect(played).toEqual([{ src: 'coin.mp3', volume: 0.8 }]);
	sound.play('coin');
	sound.play('missing');
	expect(played).toHaveLength(2);
});

test('mute and volumes are kept in this browser and heard by whoever listens', () => {
	sound = createSound({ effects: { coin: 'coin.mp3' } });

	const heard = [];

	sound.onChange(settings => heard.push(settings.muted));
	sound.setVolume('effects', 0.5);
	expect(sound.toggleMute()).toBe(true);
	sound.destroy();
	sound = createSound();
	expect(sound.settings).toMatchObject({ effects: 0.5, muted: true });
	expect(heard).toEqual([false, true]);
});

test("a looping effect plays while it's on, follows the volume, and stops when it's off", () => {
	sound = createSound({ effects: { hum: 'hum.mp3' } });
	window.dispatchEvent(new Event('pointerdown'));
	sound.loop('hum', true, { volume: 0.5 });
	sound.loop('hum', true);
	expect(played).toEqual([{ src: 'hum.mp3', volume: 0.4 }]);

	sound.toggleMute();
	sound.loop('hum', false);
	sound.toggleMute();
	sound.loop('hum', true);
	expect(played).toHaveLength(2);
});

test('a sound that arrived as the game is played plays on its channel, the newest alone when exclusive', async () => {
	sound = createSound({ channels: ['voices'] });
	window.dispatchEvent(new Event('pointerdown'));
	sound.setVolume('voices', 0.5);

	const first = sound.playUrl('one.mp3', { channel: 'voices', exclusive: true });

	sound.playUrl('two.mp3', { channel: 'voices', exclusive: true, volume: 0.5 });
	expect(played.map(({ src, volume }) => [src, volume])).toEqual([
		['one.mp3', 0.5],
		['two.mp3', 0.25],
	]);
	expect(Number.isNaN((await first).duration)).toBe(true);
});

test("a hushed channel is silent for now without changing what's kept, and a made effect is muted with the rest", () => {
	const made = [];

	globalThis.AudioContext = class {
		destination = {};
		createGain() {
			return { gain: { value: 1 }, connect() {} };
		}
	};
	sound = createSound({ effects: { beep: ({ output }) => made.push(output.gain.value), coin: 'coin.mp3' } });
	window.dispatchEvent(new Event('pointerdown'));

	sound.play('beep');
	sound.hush('effects', true);
	sound.play('coin');
	sound.play('beep');
	expect(made).toEqual([0.8]);
	expect(played).toHaveLength(0);
	expect(sound.settings.effects).toBe(0.8);

	sound.hush('effects', false);
	sound.play('coin');
	expect(played).toHaveLength(1);
	delete globalThis.AudioContext;
});

test('cut music stops the track playing dead and starts the next at full volume', () => {
	const paused = [];

	globalThis.Audio = class {
		constructor(src) {
			this.src = src;
			this.volume = 1;
		}

		play() {
			played.push({ src: this.src, volume: this.volume });

			return Promise.resolve();
		}

		pause() {
			paused.push(this.src);
		}
	};
	sound = createSound({ music: { a: 'a.mp3', b: 'b.mp3' } });
	window.dispatchEvent(new Event('pointerdown'));
	sound.music('a', { cut: true });
	sound.music('b', { cut: true });

	expect(paused).toEqual(['a.mp3']);
	expect(played).toEqual([
		{ src: 'a.mp3', volume: 0.4 },
		{ src: 'b.mp3', volume: 0.4 },
	]);
});
