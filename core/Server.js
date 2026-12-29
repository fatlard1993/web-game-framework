import { copyFileSync, existsSync, mkdirSync, statSync } from 'fs';
import os from 'os';
import path from 'path';

import { devConsole, handleExit, serve, serveStatic } from '@vanilla-bean/components/app';

import { simpleId } from '../utils/identifiers.js';
import { autoPort } from '../utils/port.js';

import { href, paths } from '../client/paths.js';

import consoleLogger from './consoleLogger.js';
import Database from './Database.js';
import { isPrivate } from './router/basicGameRoutes.js';
import { BUILD_PATH, STATUS_PATH } from './status.js';

export { BUILD_PATH, STATUS_PATH };

/**
 * Minimal WebSocket server for multiplayer games, on the server kit's `serve` (from `@vanilla-bean/components/app`)
 *
 * Features:
 * - Automatic WebSocket upgrade (at /ws by default)
 * - WebSocket client tracking
 * - Broadcasting to all clients
 * - From `serve`: cross-origin refusal, a thrown error answered (withErrors), 404 for what the router leaves, and in
 *   development the client watched and rebuilt, with its pages reloaded
 * - In development, the terminal's `b` (build) and `stop`, plus the game's own commands
 * - Optional health monitoring
 * - Optional database integration
 * @example
 * ```js
 * const server = new Server({
 *   port: 3000,
 *   Game: MyGameClass,
 *   router: (server) => (request) => { ... }, // optional
 *   devConsole: (command, server) => { ... }, // optional
 * });
 * ```
 */
// A working copy run beside the game's live one (paude's arcade, as it's built) names its own save file in
// GAME_DATABASE, so the two never write over each other's games: started from a copy of the live saves the first time
const ownSaves = live => {
	// GAME_DATA, the working copy's folder for all its files, holds its saves too when GAME_DATABASE doesn't name them
	const own =
		process.env.GAME_DATABASE ?? (process.env.GAME_DATA && path.join(process.env.GAME_DATA, path.basename(live)));

	if (!own) return live;
	if (!existsSync(own) && existsSync(live)) {
		mkdirSync(path.dirname(own), { recursive: true });
		copyFileSync(live, own);
	}

	return own;
};

// The same working copy builds its page into GAME_BUILD, so the live copy's page (client/build, built when it's
// hosted) is never swapped for one its older server doesn't match: the working copy serves from there too
const ownBuild = (build, statics) => {
	const own = process.env.GAME_BUILD;

	if (!own) return { build, statics };

	return {
		build: { ...build, outdir: own },
		statics: statics && (statics.root ? statics : { ...statics, root: own }),
	};
};

// The games a page watches, from what it announced: none for a player's page
const watchedBy = presence => {
	if (presence?.playerId !== null) return [];

	return presence.gameIds ? [...presence.gameIds] : [presence.gameId];
};

// Whether a page is open on a game: playing it, watching it, or watching it among others
const isOn = (presence, gameId) => presence?.gameId === gameId || Boolean(presence?.gameIds?.has(gameId));

export default class Server {
	/** How long a closed page's player stays here, for a reload to come back within */
	static LEFT_AFTER_MS = 5000;

	/**
	 * @param {object} options - Server configuration
	 * @param {number} options.port - Port to listen on
	 * @param {string} [options.hostname] - Hostname to bind to
	 * @param {Function} [options.router] - Optional HTTP request router: (server) => (request, bunServer) => Response
	 * @param {string} [options.wsPath] - WebSocket upgrade path
	 * @param {Function} [options.Game] - Game class to instantiate
	 * @param {object|string} [options.database] - Database instance, or a file path to create one from
	 * @param {boolean} [options.exit] - Install the exit handler that saves what's pending first (default true)
	 * @param {boolean|object} [options.static] - Serve the client's build for what the router leaves (serveStatic's options)
	 * @param {object} [options.logger] - Optional logger with info, warning, error and debug
	 * @param {number} [options.verbosity] - Log verbosity level (0-3)
	 * @param {object} [options.build] - Client build options for development's watch (buildClient's; its defaults if
	 *   omitted)
	 * @param {Function} [options.devConsole] - (command, server) => anything, for a line typed into the dev server's
	 *   terminal that isn't `b` or `stop`; without one, every game's own (`games`, `inspect <id>`, `stats`) answer
	 * @param {Function} [options.status] - (server) => [{ label, value }]: the game's own numbers worth watching from
	 *   outside, added to what /.well-known/web-game says of every game
	 * @param {string|false} [options.watch] - The path of the screen that watches a room (default paths.watch), or false
	 *   for a game without one: /.well-known/web-game links each room to it
	 * @param {boolean} [options.table] - Keep one game in being, the open table (createTable): made when none was saved,
	 *   and named by GET /table
	 * @param {object} [options.serve] - Anything else for the server kit's serve (and Bun.serve): maxRequestBodySize,
	 *   tls, the hosts it answers to
	 * @param {object} [options.websocket] - Optional websocket handlers
	 * @param {Function} [options.websocket.message] - Custom message handler (socket, message)
	 * @param {Function} [options.websocket.open] - Custom open handler (socket)
	 * @param {Function} [options.websocket.close] - Custom close handler (socket, code, reason)
	 */
	constructor({
		port,
		hostname = '0.0.0.0',
		router,
		wsPath = '/ws',
		Game,
		database,
		logger,
		verbosity,
		build,
		devConsole: commands,
		status,
		watch = paths.watch,
		websocket,
		exit = true,
		static: statics,
		table = false,
		serve: serveOptions = {},
	}) {
		this.clients = {};
		this.games = {};
		this.Game = Game;
		this.wsPath = wsPath;
		// 'auto': PORT, else the port this game had last, else 3000, else any free one (see utils/port)
		if (port === 'auto') port = autoPort();
		this.requestedPort = port;
		// Built-in files (the client's build) for what the router leaves: true for client/build, or serveStatic's options
		({ build, statics: this.statics } = ownBuild(build, statics === true ? {} : statics));
		// Where the page it serves is built: the build's own folder (a working copy's GAME_BUILD among them)
		this.buildDir = this.statics?.root ?? build?.outdir ?? 'client/build';
		this.status = status;
		this.watchPath = watch;

		this.logger = logger || consoleLogger({ verbosity });

		if (typeof database === 'string') database = new Database({ filePath: ownSaves(database), logger: this.logger });
		else if (database && !(database instanceof Database)) {
			throw new Error('Server option "database" must be a Database instance or a file path string');
		}

		this.database = database;

		// The saved games, loaded as soon as the database is read: a request about games waits for it (gamesLoaded), so
		// nothing is told a game is missing in the moment before it comes back
		this.gamesLoaded = (
			database && Game
				? new Promise(resolve =>
						database.onReady(() => {
							this._loadSavedGames();
							resolve();
						}),
					)
				: Promise.resolve()
		).then(() => {
			// The open table: the one saved, or a new one
			if (table && Game && !Object.keys(this.games).length) this.createGame({ name: 'Table' });
		});
		this.table = table;

		// On the way out (stopped, or a crash), what's waiting to be saved is written first; `exit: false` leaves the
		// process's ending to whoever runs it (a test)
		if (database && exit) handleExit({ flush: () => this.flush() });

		if (!database) this.logger.info('No database configured - games will not persist across restarts');

		// Store verbosity
		if (verbosity !== undefined) {
			this.verbosity = verbosity;
		}

		/**
		 * Settles once listening, and in development once the client's first build is done; rejects when the port is
		 * taken
		 * @type {Promise<Server>}
		 */
		this.ready = serve({
			...serveOptions,
			port,
			hostname,
			build,
			router: this._createDefaultRouter(router),
			websocket: {
				open: socket => {
					const clientId = socket.data.clientId;
					this.clients[clientId] = socket;
					this.logger.info('WebSocket connected', {
						clientId,
						totalConnections: Object.keys(this.clients).length,
					});

					// Call custom open handler if provided
					if (websocket?.open) {
						websocket.open(socket);
					}
				},
				close: (socket, code, reason) => {
					const clientId = socket.data.clientId;
					delete this.clients[clientId];
					this._leftPage(socket.data.presence);
					for (const watched of watchedBy(socket.data.presence)) this._countWatchers(watched);
					this.logger.info('WebSocket closed', {
						clientId,
						code,
						reason: reason?.toString(),
						totalConnections: Object.keys(this.clients).length,
					});

					// Call custom close handler if provided
					if (websocket?.close) {
						websocket.close(socket, code, reason);
					}
				},
				message: (socket, message) => {
					const clientId = socket.data.clientId;
					try {
						const parsed = typeof message === 'string' ? JSON.parse(message) : message;
						this.logger.debug('WebSocket message', {
							clientId,
							type: parsed.type || 'unknown',
						});

						// A page saying which game and player it is, and a player's action: the framework's own, not the
						// game's to receive
						if (parsed.type === 'presence') {
							this._onPage(socket, parsed);

							return;
						}
						if (parsed.type === 'act') {
							this._onAction(socket, parsed);

							return;
						}

						// Call custom message handler if provided
						if (websocket?.message) {
							websocket.message(socket, message);
						}
					} catch (error) {
						this.logger.warning('Invalid WebSocket message', {
							clientId,
							error: error.message,
						});
					}
				},
			},
		}).then(httpServer => {
			this.httpServer = httpServer;

			return this;
		});

		devConsole(command => this.command(command, commands));

		// Start health monitoring if logger supports it
		if (verbosity >= 1) {
			this.startHealthMonitoring();
		}
	}

	/**
	 * A page's announcement of the game it's open on: as a player (with that player's secret, if they have one), or to
	 * watch. That player is here, and the page is sent its view of the game at once.
	 * @param {object} socket - The page's socket
	 * A page can watch several games at once, naming them in `gameIds` (a TV showing every table).
	 * @param {{ gameId: string, gameIds?: string[], playerId?: string, secret?: string, watch?: boolean, left?: string }}
	 *   presence - Which game (or games) and player; or `left`, the game the page is no longer on
	 */
	_onPage(socket, { gameId, gameIds, playerId, secret, watch, left }) {
		if (left !== undefined) return this._onLeaving(socket, left);
		if (watch && Array.isArray(gameIds)) return this._onWatchingMany(socket, gameIds);

		const game = typeof gameId === 'string' ? this.games[gameId] : undefined;

		if (!game) return;

		const before = socket.data.presence;

		if (watch) socket.data.presence = { gameId, playerId: null };
		else {
			if (typeof playerId !== 'string' || !(game.isPlayersSecret?.(playerId, secret) ?? true)) {
				socket.send(JSON.stringify({ update: 'refused', gameId, error: 'That page is not that player' }));

				return;
			}
			socket.data.presence = { gameId, playerId };
			game.setOnline?.(playerId, true);
		}
		if (before?.playerId && (before.gameId !== gameId || before.playerId !== socket.data.presence.playerId))
			this._leftPage(before);
		for (const watched of watchedBy(before)) if (watched !== gameId) this._countWatchers(watched);
		if (watch) this._countWatchers(gameId);
		// The first view is for a page arriving (or back on a new connection); a page saying again where it is, as it
		// does now and then, gets an ordinary one
		const again = before?.gameId === gameId && before.playerId === socket.data.presence.playerId;

		if (game.viewFor) this._sendView(socket, game, { first: !again });
	}

	/**
	 * A page went off its game without closing (back to the lobby), as good as closed to that game. One that has since
	 * said it's on another stays there.
	 * @param {object} socket - The page's socket
	 * @param {string} gameId - The game it left
	 */
	_onLeaving(socket, gameId) {
		const before = socket.data.presence;

		if (!before || before.gameIds || before.gameId !== gameId) return;
		socket.data.presence = undefined;
		this._leftPage(before);
		for (const watched of watchedBy(before)) this._countWatchers(watched);
	}

	/**
	 * A page watching several games: each counts it as a watcher and sends it its view
	 * @param {object} socket - The page's socket
	 * @param {string[]} gameIds - The games
	 */
	_onWatchingMany(socket, gameIds) {
		const before = socket.data.presence;
		const games = gameIds.filter(id => typeof id === 'string' && this.games[id]);

		socket.data.presence = { gameId: games[0] ?? null, gameIds: new Set(games), playerId: null };
		if (before?.playerId) this._leftPage(before);
		for (const left of watchedBy(before)) if (!socket.data.presence.gameIds.has(left)) this._countWatchers(left);
		for (const id of games) {
			this._countWatchers(id);
			if (this.games[id].viewFor) this._sendView(socket, this.games[id], { first: true });
		}
	}

	/**
	 * How many pages watch a game without playing, told to the game (Game.setWatchers)
	 * @param {string} gameId - The game's
	 */
	_countWatchers(gameId) {
		const count = Object.values(this.clients).filter(socket => watchedBy(socket.data.presence).includes(gameId)).length;

		this.games[gameId]?.setWatchers?.(count);
	}

	/**
	 * A player's action from their page: run as the page's player, whatever the message says, and answered to that page
	 * alone: { update: 'acted', ack, ok, error? }
	 * @param {object} socket - The page's socket
	 * @param {{ action: string, data: *, ack?: * }} message - The action
	 */
	_onAction(socket, { action, data, ack }) {
		const { gameId, playerId } = socket.data.presence ?? {};
		const game = gameId && this.games[gameId];
		const result =
			game && (playerId || game.constructor.open)
				? game.act(playerId, action, data)
				: { ok: false, error: 'This page is not in a game' };

		socket.send(JSON.stringify({ update: 'acted', gameId, ack, ...result }));
	}

	_sendView(socket, game, { first = false } = {}) {
		const { playerId } = socket.data.presence;

		socket.send(
			JSON.stringify({ update: 'state', id: game.id, gameId: game.id, ...game.viewFor(playerId, { first }) }),
		);
	}

	/**
	 * Every page open on `game` sent its own view (Game.viewFor), and no other page
	 * @param {object} game - The game
	 */
	publish(game) {
		for (const socket of Object.values(this.clients))
			if (isOn(socket.data.presence, game.id)) this._sendView(socket, game);
	}

	/**
	 * What a game broadcasts goes to the pages open on it and to pages that haven't said where they are (the lobby, or
	 * a game's page from before it said), not to pages open on another game
	 * @param {string} gameId - The game's
	 * @param {object} data - What's sent
	 */
	gameBroadcast(gameId, data) {
		const serialized = JSON.stringify(data);

		for (const socket of Object.values(this.clients)) {
			const at = socket.data.presence?.gameId;

			if (!at || isOn(socket.data.presence, gameId)) socket.send(serialized);
		}
	}

	/**
	 * Where a phone on the same network reaches this server: this machine's first network address and the port. A page
	 * opened as localhost can't put localhost in a QR code; it asks this (GET /join-url).
	 * @returns {string|null} Like http://192.168.1.20:3000, or null with no network
	 */
	lanUrl() {
		const address = Object.values(os.networkInterfaces())
			.flat()
			.find(found => found?.family === 'IPv4' && !found.internal)?.address;

		return address ? `http://${address}:${this.port}` : null;
	}

	/**
	 * A page closed, or went elsewhere: once a moment has passed with no other page open on that player (a reload comes back
	 * within it), they're no longer here
	 * @param {{ gameId: string, playerId: string }} [presence] - Which game and player the page was
	 */
	_leftPage(presence) {
		if (!presence) return;

		setTimeout(() => {
			const still = Object.values(this.clients).some(
				other => other.data.presence?.gameId === presence.gameId && other.data.presence?.playerId === presence.playerId,
			);

			if (!still) this.games[presence.gameId]?.setOnline?.(presence.playerId, false);
		}, Server.LEFT_AFTER_MS).unref?.();
	}

	/** @returns {number} The port listened on, or the one asked for until listening */
	get port() {
		return this.httpServer?.port ?? this.requestedPort;
	}

	/** @returns {URL|undefined} The server's URL, once listening */
	get url() {
		return this.httpServer?.url;
	}

	/** @returns {string|undefined} The hostname bound, once listening */
	get hostname() {
		return this.httpServer?.hostname;
	}

	/**
	 * Restore the saved games. One record that can't be restored skips that game, not the rest of them, nor the server.
	 * @private
	 */
	_loadSavedGames() {
		const savedGames = Object.values(this.database.collections?.games?.read() || {});
		let loaded = 0;

		for (const saveState of savedGames) {
			try {
				this._constructGame({ saveState });
				loaded++;
			} catch (error) {
				this.logger.warning('Skipping a saved game that could not be restored', {
					gameId: saveState?.id,
					error: error.message,
				});
			}
		}

		this.logger.info(`Loaded ${loaded} of ${savedGames.length} games from database`);
	}

	/**
	 * Remove a game: it stops (its loops, a save still pending), its record goes from the database, and every page hears
	 * `removedGame`
	 * @param {string} id - Game ID
	 * @returns {boolean} Whether there was such a game
	 */
	removeGame(id) {
		const game = this.games[id];

		if (!game) return false;
		game.dispose?.();
		delete this.games[id];
		this.database?.collections.games?.delete({ id });
		this.socketBroadcast({ update: 'removedGame', gameId: id });

		return true;
	}

	/**
	 * Every game's pending save written now, and the database with it: for the way out
	 * @returns {Promise<void>}
	 */
	async flush() {
		for (const game of Object.values(this.games)) game.saveNow?.();
		await this.database?.write();
	}

	/**
	 * Create a new game. When its constructor throws, nothing of it stays registered or gets saved.
	 * @param {object} options - Game options
	 * @returns {object} The new game
	 */
	createGame(options) {
		return this._constructGame(options);
	}

	/**
	 * Construct a game, undoing what a failed construction registered: the base Game constructor registers the game
	 * before a subclass constructor runs, so one that throws would otherwise leave a broken game listed.
	 * @param {object} options - Game options
	 * @returns {object} The constructed game
	 */
	_constructGame(options) {
		const registered = new Set(Object.keys(this.games));

		try {
			return new this.Game({ ...options, server: this });
		} catch (error) {
			for (const id of Object.keys(this.games)) if (!registered.has(id)) delete this.games[id];

			throw error;
		}
	}

	/**
	 * Broadcast data to all connected clients
	 * @param {object} data - Data to broadcast (will be JSON stringified)
	 */
	socketBroadcast(data) {
		let serialized;
		try {
			serialized = JSON.stringify(data);
		} catch (error) {
			if (error.message.includes('cyclic')) {
				this.logger.error('Cyclic structure in broadcast data', { keys: Object.keys(data) });
				serialized = JSON.stringify({ error: 'Cyclic structure detected' });
			} else {
				throw error;
			}
		}

		Object.values(this.clients).forEach(socket => {
			socket.send(serialized);
		});
	}

	/**
	 * How the game is doing, in numbers, for whatever watches it (web-game-mother-hub): who has it open, how many games
	 * are going and the players in them, each room and where to watch it, and anything the game adds through its
	 * `status` option. Players by count only, never by name: an exposed game answers this to anyone. The rooms are the
	 * ones GET /games already lists to anyone.
	 * @returns {import('./status.js').WebGameStatus} The status
	 */
	statusReport() {
		const games = Object.values(this.games).filter(Boolean);
		// Rooms as GET /games lists them to anyone: a private game counts, but isn't named
		const listed = games.filter(game => !isPrivate(game));
		let metrics = [];

		try {
			metrics = (this.status?.(this) ?? []).filter(metric => metric && metric.label !== undefined);
		} catch (error) {
			this.logger.warning('The status option threw', { error: error.message });
		}

		return {
			connections: Object.keys(this.clients).length,
			games: games.length,
			players: games.reduce((total, game) => total + (game.players?.size ?? 0), 0),
			uptime: Math.round(process.uptime()),
			memory: process.memoryUsage().rss,
			metrics,
			rooms: listed.map(game => ({
				id: game.id,
				name: game.name,
				players: game.players?.size ?? 0,
				watch: this.watchPath ? href(this.watchPath, { gameId: game.id }) : null,
			})),
		};
	}

	/**
	 * A line typed into the dev server's terminal: the game's own commands when it has them (which can fall back to
	 * these with server.defaultCommand(line)), else the commands every game has
	 * @param {string} line - What was typed
	 * @param {Function} [own] - The game's own commands: (command, server) => anything
	 * @returns {*} What the command returned
	 */
	command(line, own) {
		return own ? own(line, this) : this.defaultCommand(line);
	}

	/**
	 * The commands every game has: games, inspect <id>, stats, and help for the rest
	 * @param {string} line - What was typed
	 * @returns {boolean} Whether it was one of them
	 */
	defaultCommand(line) {
		const [name, ...rest] = line.trim().split(/\s+/);
		const log = (...said) => console.log(...said); // eslint-disable-line no-console

		if (name === 'games') {
			log(
				Object.values(this.games).map(game => ({
					id: game.id,
					name: game.name,
					players: game.players?.size ?? 0,
					here: game.online?.size ?? 0,
					watchers: game.watchers ?? 0,
				})),
			);

			return true;
		}
		if (name === 'stats') {
			log(this.statusReport());

			return true;
		}
		if (name === 'inspect') {
			const game = this.games[rest[0]];

			log(game ? JSON.stringify(game.toSaveState(), null, 2) : `No game ${rest[0] ?? ''}: try games`);

			return true;
		}
		log('Commands: b (build), stop, games, inspect <id>, stats');

		return name === 'help';
	}

	/**
	 * Which build of the page this server serves: its index.html's time and size, read each time it's asked, so a build
	 * made while the server runs is seen without a restart. null with no build.
	 * @returns {string|null} The build's version
	 */
	buildVersion() {
		try {
			const { mtimeMs, size } = statSync(path.join(this.buildDir, 'index.html'));

			return `${Math.round(mtimeMs)}-${size}`;
		} catch {
			return null;
		}
	}

	/**
	 * Start periodic health monitoring
	 * Logs system stats every 5 minutes
	 */
	startHealthMonitoring() {
		const INTERVAL = 5 * 60 * 1000; // 5 minutes

		const logHealth = () => {
			const memory = process.memoryUsage();
			const uptime = process.uptime();

			this.logger.info('Health check', {
				uptime: `${Math.floor(uptime / 60)}m ${Math.floor(uptime % 60)}s`,
				memory: {
					rss: `${Math.round(memory.rss / 1024 / 1024)}MB`,
					heap: `${Math.round(memory.heapUsed / 1024 / 1024)}MB`,
				},
				connections: Object.keys(this.clients).length,
				games: Object.keys(this.games).length,
			});
		};

		// Initial log
		logHealth();

		// Periodic logging
		setInterval(logHealth, INTERVAL);
	}

	/**
	 * Create default router that handles WebSocket upgrade and delegates to custom router
	 * @private
	 * @param {Function} customRouter - Optional custom router function
	 * @returns {Function} Combined router function, for serve
	 */
	_createDefaultRouter(customRouter) {
		return (request, httpServer) => {
			// In development serve settles after the client's first build, and requests arrive before that
			this.httpServer ??= httpServer;

			const { pathname } = new URL(request.url);

			if (pathname === this.wsPath) {
				if (httpServer.upgrade(request, { data: { clientId: simpleId() } })) return;
			}

			if (pathname === STATUS_PATH && request.method === 'GET') return Response.json(this.statusReport());
			if (pathname === BUILD_PATH && request.method === 'GET') return Response.json({ build: this.buildVersion() });
			if (pathname === '/join-url' && request.method === 'GET') return Response.json({ url: this.lanUrl() });

			return this.gamesLoaded.then(async () => {
				if (this.table && pathname === '/table' && request.method === 'GET')
					return Response.json({ id: Object.keys(this.games)[0] ?? null });

				const answered = await customRouter?.(this)(request, httpServer);

				return answered ?? (this.statics ? serveStatic(request, this.statics) : undefined);
			});
		};
	}
}
