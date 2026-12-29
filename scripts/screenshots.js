#!/usr/bin/env bun
// The docs' pictures, taken in Chrome of games running on this checkout: a new one from the scaffold, and Doodle Duel,
// fetched from GitHub at the commit named here. Each runs from a temporary folder, on a free port, with a save file of
// its own and made-up players, so no game of yours is touched. A page that shows this computer's address, name or user
// fails instead of being saved.
//
//   bun run screenshots             every picture, into docs/img/
//   bun run screenshots hub tiles   only the ones named
import { AsyncLocalStorage } from 'async_hooks';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import { join, resolve } from 'path';

import puppeteer from 'puppeteer-core';

import { newGame } from '../bin/new-game.js';

import {
	DOODLERS,
	HALF_TYPED,
	MADE_UP_ADDRESS,
	MOON_ROOM,
	MOON_SAVES,
	MOON_SEAT,
	ROCKET,
	WORD_PACK,
	WRONG_GUESSES,
} from './screenshotScene.js';

const ROOT = resolve(import.meta.dir, '..');
const PICTURES = join(ROOT, 'docs/img');
const DOODLE_DUEL = {
	repository: 'https://github.com/fatlard1993/doodle-duel.git',
	commit: '7db1d871e8acd720a6eb372ac6f1175c3657b51a',
};
const DESKTOP = { width: 1100, height: 620 };
const TV = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const CHROMES = [
	process.env.CHROME,
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

const scratch = await mkdtemp(join(os.tmpdir(), 'wgf-screenshots-'));
const servers = [];
let browser;
let cleaning;

// Once: an interrupt closes the browser, and the picture that breaks gets here too
const cleanUp = () =>
	(cleaning ??= (async () => {
		await browser?.close();
		for (const server of servers) server.kill();
		await Promise.all(servers.map(({ exited }) => exited));
		await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	})());

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => cleanUp().finally(() => process.exit(1)));

// What several pictures share is made for the first that needs it
const once = make => {
	let made;

	return () => (made ??= make());
};

const run = async (cwd, ...command) => {
	const child = Bun.spawn(command, { cwd, stdout: 'ignore', stderr: 'pipe', env: { ...process.env, CI: '1' } });
	const said = await new Response(child.stderr).text();

	if (await child.exited) throw new Error(`${command.join(' ')} failed:\n${said}`);
};

const freePort = async () => {
	const probe = Bun.serve({ port: 0, fetch: () => new Response() });
	const { port } = probe;

	await probe.stop(true);

	return port;
};

// Installs and builds a game, and serves it from its own folder: its address
const serveGame = async folder => {
	await run(folder, 'bun', 'install');
	await run(folder, 'bun', 'run', 'build');

	const port = await freePort();
	// A working copy's folders (GAME_DATA and the rest) would send the saves somewhere other than the scratch folder
	const { GAME_DATA: _data, GAME_DATABASE: _database, GAME_BUILD: _build, ...env } = process.env;

	servers.push(
		Bun.spawn(['bun', 'server.js'], {
			cwd: folder,
			env: { ...env, NODE_ENV: 'production', PORT: String(port), HOME: scratch },
			stdout: 'ignore',
			stderr: 'inherit',
		}),
	);

	const url = `http://localhost:${port}`;

	for (let tries = 0; tries < 50; tries++) {
		if (await fetch(url).catch(() => null)) return url;
		await Bun.sleep(100);
	}

	throw new Error(`The game in ${folder} didn't start`);
};

// The framework as npm would ship it: installed from its folder, it can bring its own copy of the component library,
// and a game's theme wouldn't reach the framework's views
const packed = once(async () => {
	await run(ROOT, 'bun', 'pm', 'pack', '--ignore-scripts', '--filename', join(scratch, 'framework.tgz'));

	return `file:${join(scratch, 'framework.tgz')}`;
});

const edit = async (file, change) => {
	const text = await readFile(file, 'utf8');
	const changed = change(text);

	if (changed === text) throw new Error(`${file} isn't as this script expects it`);
	await writeFile(file, changed);
};

// A game from the scaffold as new-game makes it, with a second lobby at #/tiles that draws the games as tiles
const startMoonGame = async () => {
	const { folder } = await newGame(join(scratch, 'moon-game'), {
		title: 'Moon Game',
		framework: await packed(),
	});

	await edit(join(folder, 'client/index.js'), text =>
		text.replace(
			'[paths.hub]: Hub,',
			"[paths.hub]: Hub,\n\t'/tiles': class extends Hub { constructor(options) { super({ ...options, tiles: true }); } },",
		),
	);
	await mkdir(join(folder, 'data'));
	await writeFile(join(folder, 'data/games.json'), JSON.stringify(MOON_SAVES));

	return serveGame(folder);
};

// Doodle Duel at its commit, on this checkout of the framework rather than the release it asks for
const startDoodleDuel = async () => {
	const folder = join(scratch, 'doodle-duel');

	await mkdir(folder);
	await run(folder, 'git', 'init', '-q');
	await run(folder, 'git', 'fetch', '-q', '--depth', '1', DOODLE_DUEL.repository, DOODLE_DUEL.commit);
	await run(folder, 'git', 'checkout', '-q', 'FETCH_HEAD');

	const { peerDependencies } = await Bun.file(join(ROOT, 'package.json')).json();
	const framework = await packed();

	await edit(join(folder, 'package.json'), text => {
		const game = JSON.parse(text);

		Object.assign(game.dependencies, peerDependencies, { '@vanilla-bean/web-game-framework': framework });

		return JSON.stringify(game);
	});

	return serveGame(folder);
};

// Each game is started for the first picture that needs it
const moonGame = once(startMoonGame);
const doodleDuel = once(startDoodleDuel);

// A player with a page open on a game, as far as its server can tell: here, able to act, and sent their view
const playAs = async (url, gameId, { id: playerId, secret }) => {
	const socket = new WebSocket(`${url.replace('http', 'ws')}/ws`);
	const waiting = new Map();
	const seat = { view: null };
	let acks = 0;

	socket.addEventListener('message', ({ data }) => {
		const message = JSON.parse(data);

		if (message.update === 'state') seat.view = message;
		if (message.update === 'acted') waiting.get(message.ack)?.(message);
	});
	await new Promise((opened, failed) => {
		socket.addEventListener('open', opened, { once: true });
		socket.addEventListener('error', failed, { once: true });
	});
	socket.send(JSON.stringify({ type: 'presence', gameId, playerId, secret }));

	return Object.assign(seat, {
		act: async (action, data) => {
			const ack = ++acks;
			const answered = new Promise(answer => waiting.set(ack, answer));

			socket.send(JSON.stringify({ type: 'act', action, data, ack }));

			const { ok, error, result } = await answered;

			if (!ok) throw new Error(`${action} was refused: ${error}`);

			return result;
		},
		close: () => socket.close(),
	});
};

const until = async (what, test, tries = 200) => {
	for (let tried = 0; tried < tries; tried++) {
		const found = await test();

		if (found) return found;
		await Bun.sleep(100);
	}

	throw new Error(`Waited too long for ${what}`);
};

const post = async (url, body) => {
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});

	if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);

	return response.json();
};

const networkAddresses = () =>
	Object.values(os.networkInterfaces())
		.flat()
		.filter(({ internal }) => !internal)
		.map(({ address }) => address);
const secrets = [...networkAddresses(), os.hostname(), os.userInfo().username].map(
	secret => new RegExp(`(?<![\\w.])${secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.])`, 'i'),
);

// Which pages each picture opened, closed once it's taken
const opened = new AsyncLocalStorage();

// A page of its own browser, with what `kept` holds in its localStorage
const openPage = async (address, viewport, kept = {}) => {
	const context = await browser.createBrowserContext();
	const page = await context.newPage();

	opened.getStore().push(context);
	page.setDefaultTimeout(10_000);
	page.on('pageerror', error => console.error(`A page failed: ${error.message}`));
	await page.setViewport(viewport);
	await page.evaluateOnNewDocument(entries => {
		for (const [key, value] of entries) localStorage.setItem(key, value);
	}, Object.entries(kept));
	await page.setRequestInterception(true);
	page.on('request', request =>
		new URL(request.url()).pathname === '/join-url'
			? request.respond({ contentType: 'application/json', body: JSON.stringify({ url: MADE_UP_ADDRESS }) })
			: request.continue(),
	);
	await page.goto(address, { waitUntil: 'networkidle2' });
	await page.evaluate(() => document.fonts.ready);
	await Bun.sleep(300);

	return page;
};

// The page's picture, once nothing of this computer is in it
const picture = async (page, options) => {
	const shown = await page.evaluate(() => document.documentElement.outerHTML);
	const secret = secrets.find(each => each.test(shown));

	if (secret) throw new Error(`The page shows something of this computer's own: ${secret}`);

	return page.screenshot(options);
};

const press = async (page, name) => {
	const button = await page.evaluateHandle(
		wanted =>
			[...document.querySelectorAll('button, a')].find(
				each =>
					each.checkVisibility() &&
					[each.textContent.trim(), each.getAttribute('aria-label'), each.title].includes(wanted),
			),
		name,
	);

	if (!button.asElement()) throw new Error(`Nothing to press reads "${name}"`);
	await button.asElement().click();
};

// Screens side by side on one dark sheet, as the devices they are: each { shot, width, height, tv }
const together = async (screens, padding = 32) => {
	const page = await openPage('about:blank', { width: 2000, height: 1200 });

	await page.setContent(
		`<body style="margin:0"><main style="display:inline-flex;align-items:center;gap:${padding}px;padding:${padding}px;background:#17181c">${screens
			.map(
				({ shot, width, height, tv }) =>
					`<img width="${width}" height="${height}" style="border:${tv ? 12 : 8}px solid #050506;border-radius:${tv ? 14 : 34}px;outline:1px solid #4a4c55" src="data:image/png;base64,${Buffer.from(shot).toString('base64')}">`,
			)
			.join('')}</main></body>`,
	);

	return (await page.$('main')).screenshot();
};
const phone = (shot, width = 270) => ({ shot, width, height: Math.round((width * PHONE.height) / PHONE.width) });

// The new game with someone in every seat of it, so its lists show them here
const everyoneHere = once(async () => {
	const url = await moonGame();

	for (const { id: gameId, players } of Object.values(MOON_SAVES.games))
		for (const player of players) await playAs(url, gameId, player);

	return url;
});

const moonSeat = { [`wgf.seat.${MOON_ROOM}`]: MOON_SEAT };

const shots = {
	// Doodle Duel in the middle of a turn: one phone draws, one guesses, and a TV shows everyone
	playing: async () => {
		const url = await doodleDuel();
		const game = await post(`${url}/games`, { name: 'Friday doodles' });
		const joined = [];

		for (const { name } of DOODLERS) joined.push(await post(`${url}/games/${game.id}/join`, { name }));

		const seats = await Promise.all(joined.map(player => playAs(url, game.id, player)));

		for (const [at, { face }] of DOODLERS.entries()) await seats[at].act('avatar', { kind: face });

		const pack = await seats[0].act('packSave', WORD_PACK);

		await seats[0].act('setup', { mode: 'words', sets: [`pack:${pack}`], turnMs: 40_000 });

		const phoneOf = at =>
			openPage(`${url}/#/play/${game.id}`, PHONE, {
				[`wgf.seat.${game.id}`]: joined[at].id,
				[`wgf.secret.${joined[at].id}`]: joined[at].secret,
				avatar: DOODLERS[at].face,
			});
		const [tv, drawing, guessing] = await Promise.all([
			openPage(`${url}/#/watch/${game.id}`, TV),
			phoneOf(0),
			phoneOf(1),
		]);

		await seats[0].act('start');

		const choices = await until(
			'the words to pick from',
			() => seats[0].view?.state.choices?.length && seats[0].view.state.choices,
		);

		await seats[0].act('pick', { index: choices.indexOf(WORD_PACK.words[0]) });
		for (const { points, ...pen } of ROCKET) await seats[0].act('stroke', { start: true, ...pen, points });
		for (const [at, text] of WRONG_GUESSES) await seats[at].act('guess', { text });
		for (const letter of HALF_TYPED) await press(guessing, letter);
		await until("the word's length to show", () => seats[1].view.state.pattern);
		await Bun.sleep(500);

		const [tvShot, drawingShot, guessingShot] = [await picture(tv), await picture(drawing), await picture(guessing)];

		for (const seat of seats) seat.close();

		return together([phone(drawingShot), { shot: tvShot, width: 1040, height: 585, tv: true }, phone(guessingShot)]);
	},

	// Doodle Duel's TV while it waits: the code a phone joins with
	'tv-waiting': async () => {
		const url = await doodleDuel();
		const game = await post(`${url}/games`, { name: 'Saturday doodles' });
		const player = await post(`${url}/games/${game.id}/join`, { name: DOODLERS[0].name });
		const seat = await playAs(url, game.id, player);
		const tv = await openPage(`${url}/#/watch/${game.id}`, TV);

		await tv.waitForSelector('canvas');
		await Bun.sleep(500);

		const shot = await picture(tv);

		seat.close();

		return shot;
	},

	// A game fresh from the scaffold: its first screen, and playing it
	'new-game': async () => {
		const url = await everyoneHere();
		const start = await openPage(`${url}/#/`, PHONE);
		const play = await openPage(
			`${url}/#/play/${MOON_ROOM}`,
			{ ...PHONE, width: PHONE.height, height: PHONE.width },
			moonSeat,
		);
		const [startShot, playShot] = [await picture(start), await picture(play)];

		return together([phone(startShot), { shot: playShot, width: 844, height: 390 }]);
	},

	'join-card': async () => {
		const page = await openPage(`${await everyoneHere()}/#/play/${MOON_ROOM}`, DESKTOP, moonSeat);

		await press(page, 'Someone else joins');
		await page.waitForSelector('dialog[open] .address');
		await Bun.sleep(500);

		return picture(page);
	},

	hub: async () => picture(await openPage(`${await everyoneHere()}/#/hub`, { width: 1100, height: 260 })),
	'hub-phone': async () => picture(await openPage(`${await everyoneHere()}/#/hub`, { ...PHONE, height: 560 })),
	tiles: async () => picture(await openPage(`${await everyoneHere()}/#/tiles`, { width: 1100, height: 260 }, moonSeat)),
};

try {
	const wanted = process.argv.slice(2);
	const unknown = wanted.filter(name => !shots[name]);

	if (unknown.length) throw new Error(`No picture called ${unknown.join(', ')}: ${Object.keys(shots).join(', ')}`);

	browser = await puppeteer.launch({
		executablePath: CHROMES.find(candidate => candidate && Bun.file(candidate).size),
		userDataDir: join(scratch, 'chrome'),
		env: { ...process.env, TMPDIR: scratch, TZ: 'UTC' },
		pipe: true,
		args: [
			'--lang=en-US',
			'--mute-audio',
			// The pictures are taken together, so a page is often behind another
			'--disable-renderer-backgrounding',
			'--disable-backgrounding-occluded-windows',
			'--disable-background-timer-throttling',
		],
	});

	const takeShot = async name => {
		const contexts = [];

		await Bun.write(join(PICTURES, `${name}.png`), await opened.run(contexts, shots[name]));
		await Promise.all(contexts.map(context => context.close()));
		console.log(`docs/img/${name}.png`);
	};

	await Promise.all((wanted.length ? wanted : Object.keys(shots)).map(takeShot));
} finally {
	await cleanUp();
}
