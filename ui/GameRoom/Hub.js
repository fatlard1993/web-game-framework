import { Link, Button, Notify, EmptyState, copyToClipboard } from '@vanilla-bean/components';

import { View } from '../layout/index.js';
import { getGames, href, onMessage, pathsWith, seatedGames } from '../../client/index.js';
import { joinUrl } from '../../client/joinUrl.js';
import { GameList, GameListText } from './GameList.js';
import GameInfoPopover from './GameInfoPopover.js';
import GameTiles from './GameTiles.js';

export default class Hub extends View {
	static schema = {
		containerComponent: {},
		noGamesText: {},
		noGamesMessage: {},
		gamesFoundText: {},
		gamesFoundTextFn: {},
		buttons: {},
		watch: { default: true },
		popoverOptions: {},
		// The games as tiles (GameTiles) rather than a list: true, or GameTiles' options
		tiles: {},
		// The paths that differ from the framework's, by name (client/paths.js): the links to each game build from them
		paths: {},
	};

	constructor(options, ...children) {
		super(
			{
				...options,
				// The games read best in a column on a wide screen
				body: { column: true, ...options.body },
				toolbar: {
					heading: options.toolbar?.heading || 'Game Hub',
					left: options.toolbar?.left || [],
					right: [
						new Link({
							textContent: options.toolbar?.createText || 'Create a game',
							href: options.toolbar?.createHref || href(pathsWith(options.paths).create),
							variant: 'button',
							tooltip: false,
						}),
					],
				},
			},
			...children,
		);
	}

	build() {
		super.build();
		this._init();
	}

	async _init() {
		this._socketCleanup?.();

		if (this.options.tiles) {
			this._body.empty();
			new GameTiles({
				watch: this.options.watch,
				...(this.options.paths && { paths: this.options.paths }),
				...(typeof this.options.tiles === 'object' && this.options.tiles),
				appendTo: this._body,
			});

			return;
		}

		// Loading until the list first shows; after that, a live update keeps it on screen until the new one is here
		if (!this._listed) {
			this._body.empty();
			new EmptyState({ loading: true, appendTo: this._body });
		}

		// The private games this browser sits in are listed beside everyone's
		const seated = seatedGames();
		const games = await getGames({ ...(seated.length && { searchParameters: { include: seated.join(',') } }) });

		this._body.empty();

		// Each game's info popover, made the first time its button is pressed; gone with the list it was opened from
		const popovers = new Map();

		this.replaceCleanup('gamePopovers', () => popovers.forEach(popover => popover.destroy()));

		if (games.status === 'error') {
			this._listed = false;
			new EmptyState({
				title: "Couldn't load the games",
				failed: games,
				retry: () => {
					// A refusal is cached like a list: ask again
					games.invalidateCache();
					this._init();
				},
				appendTo: this._body,
			});
			return;
		}

		this._listed = true;

		const socketCleanup = onMessage(data => {
			if (
				data.update === 'newGame' ||
				data.update === 'removedGame' ||
				data.update === 'addPlayer' ||
				data.update === 'removePlayer'
			) {
				games.invalidateCache();
				this._init();
			}
		});

		this._socketCleanup = socketCleanup;
		this.addCleanup('socketCleanup', () => this._socketCleanup?.());

		if (!games.body?.length) {
			// Allow games to provide their own container component for empty state
			if (this.options.containerComponent && this.options.noGamesText) {
				const ContainerComponent = this.options.containerComponent;
				this.container = new ContainerComponent({
					appendTo: this._body,
					textContent: this.options.noGamesText,
				});
			} else {
				new EmptyState({
					icon: 'gamepad',
					title: 'No games yet',
					message: this.options.noGamesMessage || 'No games found. Create one to get started!',
					appendTo: this._body,
				});
			}
			return;
		}

		const routes = pathsWith(this.options.paths);
		const gameList = new GameList({
			items: games.body.map(({ id, name, players }) => ({
				append: [
					new GameListText({ content: name }),
					new Button({
						content: this.options.buttons?.linkText || 'Copy link',
						variant: 'flat',
						onPointerPress: async () => {
							// An address a phone on the network can open, not localhost
							copyToClipboard(await joinUrl(id, routes.join));

							// Beside the button pressed
							new Notify({ content: 'Copied link to clipboard!', intent: 'success', timeout: 1300 });
						},
					}),
					new Button({
						content: this.options.buttons?.infoText || 'Show info',
						variant: 'flat',
						onPointerPress: async ({ currentTarget }) => {
							let popover = popovers.get(id);

							// One that destroyed itself (its game couldn't be loaded) is off the page: make another
							if (!popover?.elem.isConnected) {
								popover = new GameInfoPopover({
									gameId: id,
									autoOpen: false,
									// A press anywhere else closes it, another game's Show info among them
									outsideClose: true,
									...(this.options.paths && { paths: this.options.paths }),
									...this.options.popoverOptions,
								});
								popovers.set(id, popover);
							}

							// Under its button, which toggles it, once its game is in: placed empty, it would grow past the room it was given
							await popover.loaded;
							popover.open({ anchor: currentTarget });
						},
					}),
					new Link({
						content: this.options.buttons?.joinText || 'Join',
						href: href(routes.join, { gameId: id }),
						variant: 'button',
						tooltip: false,
					}),
					this.options.watch &&
						new Link({
							content: this.options.buttons?.watchText || 'Watch',
							href: href(routes.watch, { gameId: id }),
							variant: 'flat',
							tooltip: false,
						}),
					new GameListText({ content: `${players.length}` }),
				].filter(Boolean),
			})),
		});

		// Allow games to provide their own container component for games list
		if (this.options.containerComponent && (this.options.gamesFoundText || this.options.gamesFoundTextFn)) {
			const ContainerComponent = this.options.containerComponent;
			const gamesText = this.options.gamesFoundTextFn
				? this.options.gamesFoundTextFn(games.body.length)
				: this.options.gamesFoundText;

			this.container = new ContainerComponent(
				{
					appendTo: this._body,
					textContent: gamesText,
				},
				gameList,
			);
		} else {
			this._body.append(gameList);
		}
	}
}
