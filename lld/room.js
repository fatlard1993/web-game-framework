import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { WebSocket as Socket } from 'ws';

import Game from '../core/Game.js';
import RealServer from '../core/Server.js';
import { refuse } from '../core/actions.js';
import basicGameRoutes from '../core/router/basicGameRoutes.js';
import { createTable } from '../core/table.js';

// What the documents' claims run in: a real server, and pages that are real sockets to it. A document names this as its
// companion, which is loaded before the module it describes, so a client module finds this in place of the browser.

const quiet = { info() {}, debug() {}, warning() {}, error() {} };

// The framework's own waits, short enough to sit through
const LEFT_AFTER_MS = 60;
const SAVE_WITHIN_MS = 50;

// The server serves its built page and answers with Bun's own Response, not the test DOM's
process.env.NODE_ENV = 'production';
globalThis.Response = (await Bun.fetch('data:,')).constructor;

const until = async (met, what) => {
	for (let waited = 0; waited < 2000; waited += 2) {
		if (met()) return;
		await Bun.sleep(2);
	}
	throw new Error(`Waited 2s for ${what}`);
};

/**
 * A game of cards on a Game class (the one described, when it is): each player's page is shown its own hand, and the
 * others' only by how many cards they hold
 */
const cardsOn = Base =>
	class Cards extends Base {
		constructor(options) {
			super(options);
			if (options.decks === 0) refuse('Pick at least one deck');
			this.state = options.saveState?.state ?? { hands: {}, turns: 0 };
		}

		actions = {
			take(player, { card }) {
				if (card === 'joker') refuse('No jokers');
				(this.state.hands[player.id] ??= []).push(card);
				this.state.turns++;
			},
			shuffle() {
				this.state.turns++;
			},
			broken() {
				throw new Error('the deck is at /home/dealer/deck.js');
			},
		};

		viewFor(playerId, { first } = {}) {
			const { hands } = this.state;

			return {
				...this.toClient(),
				first,
				mine: hands[playerId] ?? [],
				held: Object.fromEntries(Object.entries(hands).map(([id, cards]) => [id, cards.length])),
			};
		}

		toSaveState() {
			return { ...super.toSaveState(), state: this.state };
		}
	};

/** One page's connection, and everything it was sent */
class Page {
	heard = [];

	constructor(url) {
		this.socket = new Socket(`${url}/ws`);
		this.socket.on('message', data => this.heard.push(JSON.parse(data)));
		this.opened = new Promise((resolve, reject) => {
			this.socket.on('open', resolve);
			this.socket.on('error', reject);
		});
	}

	/** The views of a game it was sent, in order */
	get views() {
		return this.heard.filter(({ update }) => update === 'state');
	}

	get view() {
		return this.views.at(-1);
	}

	/** What else it was sent, by name */
	get updates() {
		return this.heard.map(({ update }) => update).filter(update => update !== 'state' && update !== 'acted');
	}

	/** Says something to the server; settled once everything sent this page up to its answer has arrived */
	async say(message) {
		this.socket.send(JSON.stringify(message));
		await this.settled();
	}

	/** Every message is answered in order, so once this one is, nothing sent before it is still on its way */
	async settled() {
		const ack = `settled ${Math.random()}`;

		this.socket.send(JSON.stringify({ type: 'act', action: 'no such action', ack }));
		await until(() => this.heard.some(message => message.ack === ack), 'the server to answer');
		this.heard = this.heard.filter(message => message.ack !== ack);
	}

	/** An action, answered; whatever else `claims` says rides along in the message */
	async act(action, data, claims) {
		const ack = `act ${Math.random()}`;

		this.socket.send(JSON.stringify({ ...claims, type: 'act', action, data, ack }));
		await until(() => this.heard.some(message => message.ack === ack), 'an answer to the action');

		const { ok, error, result } = this.heard.find(message => message.ack === ack);

		return { ok, error, result };
	}

	forget() {
		this.heard = [];
	}

	async close() {
		const closed = new Promise(resolve => this.socket.on('close', resolve));

		this.socket.close();
		await closed;
	}
}

/** The page the client's own modules run in: its socket and its requests go to the room that has it, or nowhere */
const browser = { room: null, sockets: new Set() };

class BrowserSocket extends EventTarget {
	static CONNECTING = 0;
	static OPEN = 1;
	static CLOSING = 2;
	static CLOSED = 3;
	readyState = 0;

	constructor() {
		super();
		browser.sockets.add(this);
		if (!browser.room) {
			queueMicrotask(() => this.lost());

			return;
		}
		this.socket = new Socket(`${browser.room.origin.replace('http', 'ws')}/ws`);
		this.socket.on('open', () => {
			this.readyState = 1;
			this.dispatchEvent(new Event('open'));
		});
		this.socket.on('message', data =>
			this.dispatchEvent(Object.assign(new Event('message'), { data: data.toString() })),
		);
		this.socket.on('close', () => this.lost());
		this.socket.on('error', () => {});
	}

	send(data) {
		this.socket.send(data);
	}

	lost() {
		if (this.readyState === 3) return;
		this.readyState = 3;
		browser.sockets.delete(this);
		this.dispatchEvent(new Event('close'));
	}

	close() {
		this.socket?.terminate();
		this.lost();
	}
}

globalThis.WebSocket = BrowserSocket;
// Without its signal, which is the test DOM's and not one Bun's fetch takes
globalThis.fetch = (url, { signal: _signal, ...options } = {}) => {
	if (!browser.room) return Promise.reject(new TypeError('Failed to fetch'));

	const { pathname, search } = new URL(url?.url ?? url, 'http://page');

	return Bun.fetch(`${browser.room.origin}${pathname}${search}`, options);
};
console.error = () => {};

export default class Room {
	/** What the server logged as an error, in order */
	failures = [];

	pages = [];

	/**
	 * @param {object} [options] - The Server's options, with
	 * @param {Function} [options.Server] - The Server class: the one described, when it is
	 * @param {Function} [options.Base] - The Game class the cards are played on: the one described, when it is
	 * @param {Function} [options.routes] - The game routes: the ones described, when they are
	 * @param {boolean} [options.deleteOnlyEmpty] - The routes' option
	 * @param {Function|boolean} [options.table] - An open table that keeps score, made by this createTable, or the real one
	 * @param {object} [options.saves] - Games saved before the server starts, by id; `{}` for a file with none yet
	 */
	constructor({
		Server = RealServer,
		Base = Game,
		routes = basicGameRoutes,
		deleteOnlyEmpty,
		table,
		saves,
		...options
	} = {}) {
		Server.LEFT_AFTER_MS = LEFT_AFTER_MS;
		Base.SAVE_WITHIN_MS = SAVE_WITHIN_MS;
		if (saves) {
			this.file = join(mkdtempSync(join(tmpdir(), 'wgf-lld-')), 'games.json');
			process.on('exit', () => rmSync(dirname(this.file), { recursive: true, force: true }));
			writeFileSync(this.file, JSON.stringify({ games: saves }));
		}
		this.server = new Server({
			port: 0,
			hostname: '127.0.0.1',
			exit: false,
			logger: { ...quiet, error: said => this.failures.push(said) },
			Game: table ? (table === true ? createTable : table)({ apply: Room.score }) : cardsOn(Base),
			table: Boolean(table),
			database: this.file,
			router: running => request => routes({ logger: quiet, deleteOnlyEmpty })(request, running),
			...options,
		});
	}

	/** What an op does to the score, on the server and on the page */
	static score(state, { who, by }) {
		if (by > 10) refuse('Too many points at once');

		return { ...state, [who]: (state[who] ?? 0) + by };
	}

	get origin() {
		return `http://127.0.0.1:${this.server.port}`;
	}

	/** The room's game: its first, made when it's first asked for */
	get game() {
		return Object.values(this.server.games)[0] ?? this.another();
	}

	another(options = {}) {
		return this.server.createGame(options);
	}

	/** A page that has said nothing of where it is: the lobby's */
	async lobby() {
		await this.server.ready;

		const page = new Page(this.origin.replace('http', 'ws'));

		await page.opened;
		await page.settled();
		this.pages.push(page);

		return page;
	}

	/** A page open on a game as a player: a new one of that name, or one there already */
	async play(who, game = this.game) {
		const page = await this.lobby();

		page.player = typeof who === 'string' ? game.addPlayer(who) : who;
		await page.settled();
		page.forget();
		await page.say(this.as(page.player, game));

		return page;
	}

	/** A page watching a game, or several at once */
	async watch(...games) {
		const page = await this.lobby();
		const [first = this.game, ...more] = games;

		await page.say({
			type: 'presence',
			watch: true,
			...(more.length ? { gameIds: games.map(({ id }) => id) } : { gameId: first.id }),
		});

		return page;
	}

	/** What a player's page says as it opens on a game */
	as(player, game = this.game) {
		return { type: 'presence', gameId: game.id, playerId: player.id, secret: game.secrets.get(player.id) };
	}

	/** Everything sent to the pages so far has arrived */
	async settled() {
		for (const page of this.pages) if (page.socket.readyState === Socket.OPEN) await page.settled();
	}

	/** The pages have heard nothing yet, for what comes next */
	async quiet() {
		await this.settled();
		for (const page of this.pages) page.forget();
	}

	/** Long enough for a closed page's player to be gone, or for a change to be saved */
	async moment() {
		await Bun.sleep(LEFT_AFTER_MS * 2);
	}

	/** Waits for something to have happened */
	until(met) {
		return until(met, met);
	}

	/** What the save file holds now, by game */
	async saved() {
		return JSON.parse(await Bun.file(this.file).text()).games;
	}

	/** The server stopped, and another started on what it saved */
	async restarted(options) {
		await this.server.flush();
		this.server.httpServer.stop(true);

		const again = new Room({ saves: await this.saved(), ...options });

		await again.server.gamesLoaded;

		return again;
	}

	async ask(path, { body, ...options } = {}) {
		await this.server.ready;

		const response = await Bun.fetch(`${this.origin}${path}`, {
			...options,
			...(body && { body: JSON.stringify(body) }),
		});

		return { status: response.status, body: await response.json().catch(() => null) };
	}

	/** This browser joined to the room's game, as the lobby joins it */
	async sit(name) {
		await this.online();

		const { joinGame } = await import('../client/api.js');
		const { body } = await joinGame(this.game.id, { body: { name } });

		return body;
	}

	/** The browser's page connected to this room, as it is when the network comes back */
	async online() {
		await this.server.ready;

		for (const socket of browser.sockets) socket.close();
		browser.room = this;
		window.dispatchEvent(new Event('online'));
		await until(
			() => [...browser.sockets].some(({ readyState }) => readyState === BrowserSocket.OPEN),
			'the page to connect',
		);
	}

	/** The network goes just as the next action has been done, before its answer or anything it changed is sent */
	losesTheNextAnswer() {
		const { game } = this;
		const { act } = game;

		game.act = (...asked) => {
			delete game.act;

			const answer = act.apply(game, asked);

			this.offline();

			return answer;
		};
	}

	/** The browser's page with no network */
	offline() {
		browser.room = null;
		for (const socket of browser.sockets) socket.close();
	}
}
