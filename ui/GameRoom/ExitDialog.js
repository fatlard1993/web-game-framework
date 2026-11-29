import { Dialog, Input, Label, Notify, failureReason } from '@vanilla-bean/components';

import { deleteGame, exitGame } from '../../client/api.js';
import gameContext from '../../client/gameContext.js';
import { href, paths } from '../../client/paths.js';

/**
 * Leaving a game. The confirming button takes the player out of the game, unless they clear the checkbox, then goes to
 * the hub; a removal that fails is reported, and the player still leaves. Given `endLabel`, a button beside it ends the
 * game for everyone. `beforeExit` runs first and can keep the player in by returning false (a save still going).
 * @example new ExitDialog({ gameId, playerId, onExit: () => music.stop() });
 * @example new ExitDialog({ gameId, endLabel: 'End it for everyone', beforeExit: () => confirmUnsaved() });
 */
export default class ExitDialog extends Dialog {
	static schema = {
		// The checkbox's label
		label: { default: 'Remove me from the game' },
		// The confirming button's label
		confirmLabel: { default: 'Exit' },
		// Whose exit to send; without both, exitGame reads them from gameContext
		gameId: {},
		playerId: {},
		// Where the player goes
		hubUrl: { default: href(paths.hub) },
		// Called after the removal, before leaving, maybe async
		onExit: {},
		// Called first, maybe async: false keeps the player in the game
		beforeExit: {},
		// The label of a button that ends the game for everyone; none without it
		endLabel: {},
	};

	constructor(options = {}) {
		super({
			size: 'fit',
			header: 'Exit this game?',
			// Cancel is the dialog's cancel: flat, and never drawn in a danger dialog's red
			buttons: [
				{ textContent: 'Cancel', 'data-action': 'cancel' },
				...(options.endLabel ? [options.endLabel] : []),
				options.confirmLabel ?? ExitDialog.schema.confirmLabel.default,
			],
			onButtonPress: async ({ button, closeDialog }) => {
				if (button === this.options.confirmLabel) await this.exit();
				else if (button === this.options.endLabel) await this.end();

				closeDialog();
			},
			...options,
		});
	}

	build() {
		super.build();

		this.removePlayer = true;

		new Label(
			{ label: this.options.label, variant: 'inline-after', appendTo: this.body },
			new Input({
				type: 'checkbox',
				value: true,
				onChange: ({ value }) => {
					this.removePlayer = value;
				},
			}),
		);
	}

	/**
	 * Remove the player (if still ticked), run onExit, and go to the hub
	 */
	async exit() {
		if ((await this.options.beforeExit?.()) === false) return;

		if (this.removePlayer) {
			const { gameId, playerId } = this.options;
			const result = await exitGame(gameId && playerId ? { urlParameters: { gameId, playerId } } : {});

			if (result.status === 'error')
				new Notify({ intent: 'danger', content: `Couldn't remove you from the game: ${failureReason(result)}` });
		}

		await this.options.onExit?.();

		window.location.href = this.options.hubUrl;
	}

	/**
	 * End the game for everyone in it (deleted, so every page hears it's gone), run onExit, and go to the hub
	 */
	async end() {
		if ((await this.options.beforeExit?.()) === false) return;

		const ended = await deleteGame(this.options.gameId ?? gameContext.gameId);

		if (ended.status === 'error') {
			new Notify({ intent: 'danger', content: `Couldn't end the game: ${failureReason(ended)}` });

			return;
		}

		await this.options.onExit?.();

		window.location.href = this.options.hubUrl;
	}
}
