import { Button, Card, Component, EmptyState, Link, Notify, failureReason, styled } from '@vanilla-bean/components';

import { deleteGame } from '../../client/api.js';
import { joinAndPlay } from '../../client/join.js';
import { randomName, watchGames } from '../../client/lobby.js';
import { href, pathsWith } from '../../client/paths.js';
import { lastName } from '../../client/secrets.js';

const Tile = styled(
	Card,
	({ colors, fontSize, radius, space }) => `
		display: flex;
		flex-direction: column;
		gap: ${space.sm};
		margin: 0;
		min-width: 0;

		& > .name {
			font-size: ${fontSize.lg};
			font-weight: 600;
			overflow-wrap: anywhere;
		}

		& > .players {
			display: flex;
			flex-wrap: wrap;
			gap: ${space.xs};
			min-height: 1.5em;
			color: ${colors.muted};
		}

		& > .players > .player {
			padding: 0 ${space.sm};
			border-radius: ${radius.pill};
			background: ${colors.raised};
		}

		& > .players > .player.away {
			opacity: 0.5;
		}

		& > .actions {
			display: flex;
			flex-wrap: wrap;
			gap: ${space.sm};
			margin-top: auto;
		}

		& > .actions > .play {
			flex: 1 1 auto;
		}
	`,
);

/**
 * The games as tiles to pick from, picture first: each a card with its name, who's in it (here or away), and what this
 * browser can do with it: play (its seat) or join, watch, and bin it with a second press. Kept current by itself
 * (watchGames) unless given `games`. A game draws each tile's content its own way with `tile(game)`, under the actions.
 * Joining needs no form: the player takes the name they had last, or an animal's.
 * @example new GameTiles({ appendTo: view, tile: game => new Elem({ textContent: game.state?.mode }) })
 */
export default class GameTiles extends styled(
	Component,
	({ space }) => `
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
		gap: ${space.md};
		padding: ${space.sm} 0;
	`,
) {
	static schema = {
		// The games to show; without them the tiles follow the server's list themselves
		games: { data: true },
		// (game) => content of the game's own for its tile
		tile: {},
		// (game) => what pressing play does (default: play the seat, or join as a new player)
		onPlay: {},
		// Whether a tile can bin its game, with a second press (default true)
		bin: { default: true },
		// Whether a tile has Watch (default true)
		watch: { default: true },
		// What an empty list says
		emptyTitle: { default: 'No games yet' },
		emptyMessage: { default: 'Make one to start playing.' },
		// The game's paths that differ from the framework's
		paths: { data: true },
	};

	build() {
		super.build?.();

		if (this.options.games) return this.show({ games: this.options.games });

		this.addCleanup(
			'watchGames',
			watchGames(change => this.show(change)),
		);
	}

	/**
	 * Draws the tiles for a list of games, or its loading or failure
	 * @param {{ games: object[], loading?: boolean, failed?: object, retry?: Function }} change - What watchGames says
	 */
	show({ games, loading, failed, retry }) {
		this.empty();

		if (loading) return new EmptyState({ loading: true, appendTo: this });
		if (failed) return new EmptyState({ title: "Couldn't load the games", failed, retry, appendTo: this });
		if (!games.length)
			return new EmptyState({
				icon: 'gamepad',
				title: this.options.emptyTitle,
				message: this.options.emptyMessage,
				appendTo: this,
			});

		for (const game of games) this.tileOf(game);
	}

	tileOf(game) {
		const routes = pathsWith(this.options.paths);
		// What play does: the game's own, back to this browser's seat, or a new player who needn't type a name
		const play = () => {
			if (this.options.onPlay) return this.options.onPlay(game);
			if (game.seat) return (window.location.href = href(routes.play, { gameId: game.id }));

			return joinAndPlay(game.id, { name: lastName() || randomName(), paths: this.options.paths });
		};

		return new Tile({
			addClass: ['game', game.seat && 'seated'],
			appendTo: this,
			append: [
				new Component({ addClass: 'name', textContent: game.name }),
				new Component({
					addClass: 'players',
					append: (game.players ?? []).map(
						player =>
							new Component({
								addClass: ['player', player.online === false && 'away'],
								textContent: player.avatar ? `${player.avatar} ${player.name}` : player.name,
							}),
					),
				}),
				this.options.tile?.(game),
				new Component({
					addClass: 'actions',
					append: [
						new Button({
							addClass: 'play',
							icon: 'play',
							textContent: game.seat ? 'Play' : 'Join',
							onPointerPress: play,
						}),
						this.options.watch &&
							new Link({
								icon: 'eye',
								variant: 'flat',
								href: href(routes.watch, { gameId: game.id }),
								'aria-label': 'Watch',
								tooltip: false,
							}),
						this.options.bin &&
							new Button({
								icon: 'trash',
								variant: 'flat',
								'aria-label': 'Bin it',
								confirm: 'Bin it?',
								onPointerPress: async () => {
									const binned = await deleteGame(game.id);

									if (binned.status === 'error')
										new Notify({ intent: 'danger', content: `Couldn't bin it: ${failureReason(binned)}` });
								},
							}),
					].filter(Boolean),
				}),
			].filter(Boolean),
		});
	}
}
