// A game's sound, one way for every game: effects that can overlap (each played from a small pool, or made on the spot
// by a function), effects that loop (an engine hum), music that loops and crossfades from one track to the next (or
// cuts), a sound that arrives while the game is played (a line said aloud), a volume for each channel and a mute kept
// in this browser, and nothing lost to the browser's rule that sound waits for a first tap: what was asked for before
// it plays once the page is touched.

const SETTINGS = 'wgf.sound';
const POOL = 4;
const FADE_MS = 800;
const FADE_STEP_MS = 40;

// A channel's volume until the player sets one
const CHANNEL_LEVEL = 0.8;

const loadSettings = channels => {
	const defaults = { effects: 0.8, music: 0.4, muted: false };

	for (const channel of channels) defaults[channel] = CHANNEL_LEVEL;

	try {
		return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') };
	} catch {
		return defaults;
	}
};

/**
 * The sound for a game. `effects` and `music` map names to the files' addresses (an imported mp3 gives its address); an
 * effect can instead be a function that makes the sound itself, `({ context, output }) => void`, with the page's
 * AudioContext and a gain node at the effect's volume to connect to, so a made sound is muted with the rest.
 * `channels` names volumes of the game's own beside effects and music (voices, alerts), each a channel a sound plays on.
 * @example
 * import coin from './sounds/coin.mp3';
 * import level from './sounds/level.mp3';
 * const beep = ({ context, output }) => {
 *   const tone = context.createOscillator();
 *   tone.connect(output);
 *   tone.start();
 *   tone.stop(context.currentTime + 0.1);
 * };
 * const sound = createSound({ effects: { coin, beep }, music: { level }, channels: ['voices'] });
 * sound.music('level');
 * sound.play('coin');
 * const { duration } = await sound.playUrl(lineAddress, { channel: 'voices', exclusive: true });
 * @param {object} [options] - Options
 * @param {object} [options.effects] - { [name]: address or function }
 * @param {object} [options.music] - { [name]: address }
 * @param {string[]} [options.channels] - The game's own volumes, by name
 * @returns {object} play, loop, playUrl, music, hush, setVolume, toggleMute, settings, onChange, context, destroy
 */
export const createSound = ({ effects = {}, music = {}, channels = [] } = {}) => {
	const settings = loadSettings(channels);
	const pools = {};
	const loops = new Map();
	const voices = new Map();
	const hushed = new Set();
	const listeners = new Set();
	let unlocked = false;
	let pending = [];
	let track = null;
	let trackName = null;
	let context = null;

	const save = () => {
		try {
			localStorage.setItem(SETTINGS, JSON.stringify(settings));
		} catch {
			// Not kept this time
		}
		for (const listener of listeners) listener({ ...settings });
	};

	const level = kind => (settings.muted || hushed.has(kind) ? 0 : (settings[kind] ?? CHANNEL_LEVEL));

	// The page's AudioContext, made once sound may play, for effects made on the spot
	const contextOf = () => {
		const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;

		context ??= Context ? new Context() : null;
		if (context?.state === 'suspended') context.resume?.();

		return context;
	};

	// Every sound already playing set to its channel's level now: after a volume, the mute or a hush changed
	const refresh = () => {
		if (track) track.volume = level('music');
		for (const { audio, channel, volume } of loops.values()) audio.volume = Math.min(1, volume * level(channel));
		for (const [channel, { audio, volume }] of voices) audio.volume = Math.min(1, volume * level(channel));
	};

	const poolOf = name => {
		if (typeof effects[name] !== 'string') return null;
		pools[name] ??= { at: 0, players: Array.from({ length: POOL }, () => new Audio(effects[name])) };

		return pools[name];
	};

	// Played now when sound may play, or kept for the first tap
	const whenUnlocked = run => (unlocked ? run() : pending.push(run));

	const unlock = () => {
		if (unlocked) return;
		unlocked = true;
		for (const run of pending.splice(0)) run();
	};

	for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, unlock, { once: true, capture: true });

	const fade = (audio, from, to, then) => {
		const steps = Math.max(1, Math.round(FADE_MS / FADE_STEP_MS));
		let step = 0;

		audio.volume = from;

		const timer = setInterval(() => {
			step++;
			audio.volume = Math.min(1, Math.max(0, from + ((to - from) * step) / steps));
			if (step >= steps) {
				clearInterval(timer);
				then?.();
			}
		}, FADE_STEP_MS);
	};

	return {
		/**
		 * Plays an effect, overlapping itself up to a few at once; one that's a function makes its sound now
		 * @param {string} name - The effect
		 * @param {object} [options] - { volume } from 0 to 1, times the channel's volume; { channel }, effects by default
		 */
		play: (name, { volume = 1, channel = 'effects' } = {}) => {
			if (!level(channel)) return;

			if (typeof effects[name] === 'function')
				return whenUnlocked(() => {
					const made = contextOf();

					if (!made) return;

					const output = made.createGain();

					output.gain.value = Math.min(1, volume * level(channel));
					output.connect(made.destination);
					effects[name]({ context: made, output });
				});

			const pool = poolOf(name);

			if (!pool) return;
			whenUnlocked(() => {
				const player = pool.players[pool.at++ % POOL];

				player.currentTime = 0;
				player.volume = Math.min(1, volume * level(channel));
				player.play().catch(() => {});
			});
		},

		/**
		 * Loops an effect for as long as it's on (an engine hum while thrusting), at the channel's volume as it changes
		 * @param {string} name - The effect
		 * @param {boolean} on - Whether it plays
		 * @param {object} [options] - { volume } from 0 to 1; { channel }, effects by default
		 */
		loop: (name, on, { volume = 1, channel = 'effects' } = {}) => {
			const playing = loops.get(name);

			if (!on) {
				playing?.audio.pause();
				loops.delete(name);

				return;
			}
			if (playing || typeof effects[name] !== 'string') return;

			const audio = new Audio(effects[name]);

			audio.loop = true;
			audio.volume = Math.min(1, volume * level(channel));
			loops.set(name, { audio, channel, volume });
			whenUnlocked(() => loops.get(name)?.audio === audio && audio.play().catch(() => {}));
		},

		/**
		 * Plays a sound from an address that arrived as the game is played (a line said aloud), once, on a channel.
		 * Resolves once it's known how long it plays, in seconds at its rate (NaN when that isn't known).
		 * @param {string} url - The sound's address
		 * @param {object} [options] - { volume } from 0 to 1; { rate } to play it faster or slower; { channel }, effects
		 *   by default; { exclusive } to stop the channel's sound before it, so the newest one is heard alone
		 * @returns {Promise<{ duration: number }>} How long it plays
		 */
		playUrl: (url, { volume = 1, rate = 1, channel = 'effects', exclusive = false } = {}) => {
			const audio = new Audio(url);

			audio.playbackRate = rate;
			audio.volume = Math.min(1, volume * level(channel));
			if (exclusive) {
				voices.get(channel)?.audio.pause();
				voices.set(channel, { audio, volume });
			}
			whenUnlocked(() => {
				if (exclusive && voices.get(channel)?.audio !== audio) return;
				audio.play().catch(() => {});
			});

			return new Promise(resolve => {
				const known = () => resolve({ duration: (audio.duration || Number.NaN) / rate });

				if (Number.isFinite(audio.duration) && audio.duration > 0) return known();
				if (typeof audio.addEventListener !== 'function') return resolve({ duration: Number.NaN });
				audio.addEventListener('loadedmetadata', known, { once: true });
				audio.addEventListener('error', () => resolve({ duration: Number.NaN }), { once: true });
			});
		},

		/**
		 * Silences a channel for now (not kept): a phone hushes the show's sound while a TV plays it
		 * @param {string} channel - effects, music or a channel of the game's own
		 * @param {boolean} on - Whether it's hushed
		 */
		hush: (channel, on) => {
			if (on) hushed.add(channel);
			else hushed.delete(channel);
			refresh();
		},

		/** The page's AudioContext, once sound may play (null before the first tap, or with none) */
		get context() {
			return unlocked ? contextOf() : null;
		},

		/**
		 * Loops a music track, crossfading from the one playing; the same track again carries on, and null fades out.
		 * `cut` stops the one playing dead and starts this one at full volume, for a beat that drops out and back in.
		 * @param {string|null} name - The track, or null for none
		 * @param {object} [options] - { cut }
		 */
		music: (name, { cut = false } = {}) => {
			if (name === trackName) return;
			trackName = name;

			const leaving = track;

			track = null;
			if (leaving && cut) leaving.pause();
			else if (leaving) fade(leaving, leaving.volume, 0, () => leaving.pause());
			if (!name || !music[name]) return;

			const coming = new Audio(music[name]);

			coming.loop = true;
			track = coming;
			whenUnlocked(() => {
				if (track !== coming) return;
				coming.volume = cut ? level('music') : 0;
				coming.play().catch(() => {});
				if (!cut) fade(coming, 0, level('music'));
			});
		},

		/**
		 * Sets the volume of effects, music or a channel of the game's own, from 0 to 1, kept in this browser
		 * @param {string} kind - Which
		 * @param {number} value - How loud
		 */
		setVolume: (kind, value) => {
			settings[kind] = Math.min(1, Math.max(0, Number(value) || 0));
			refresh();
			save();
		},

		/** Mutes everything, or lets it play again, kept in this browser; returns whether it's muted now */
		toggleMute: () => {
			settings.muted = !settings.muted;
			refresh();
			save();

			return settings.muted;
		},

		/** The current volumes and mute */
		get settings() {
			return { ...settings };
		},

		/** Hears each change to the settings; returns how to stop hearing */
		onChange: listener => {
			listeners.add(listener);

			return () => listeners.delete(listener);
		},

		/** Stops the music and lets go of everything */
		destroy: () => {
			track?.pause();
			track = null;
			trackName = null;
			for (const { audio } of [...loops.values(), ...voices.values()]) audio.pause();
			loops.clear();
			voices.clear();
			context?.close?.();
			context = null;
			pending = [];
			listeners.clear();
			window.removeEventListener('pointerdown', unlock, { capture: true });
			window.removeEventListener('keydown', unlock, { capture: true });
		},
	};
};
