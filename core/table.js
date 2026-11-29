import { refuse } from './actions.js';
import Game from './Game.js';

/**
 * An open table: one shared state anyone's page may change, seated or not (game-night's library and its tools, a
 * scoreboard on the wall). Changes are ops, each applied by `apply(state, op)` (the same function the page applies
 * them with, so a change shows at once there and the server's state catches up), and the table counts its versions.
 * The Server keeps one in being with `table: true`; a page opens it with openTable.
 * @example
 * // shared/ops.js, imported by the server and the page
 * export const apply = (state, op) => (op.kind === 'score' ? { ...state, [op.who]: (state[op.who] ?? 0) + op.by } : state);
 * // server.js
 * new Server({ Game: createTable({ apply, initial: () => ({}) }), table: true, ... });
 * @param {object} options - Options
 * @param {Function} options.apply - (state, op) => the state after it; throw refuse('why') to turn an op down
 * @param {Function} [options.initial] - () => a new table's state
 * @param {number} [options.maxOps] - The most ops one change may carry (default 100)
 * @returns {Function} The table's Game class
 */
export const createTable = ({ apply, initial = () => ({}), maxOps = 100 }) =>
	class Table extends Game {
		static open = true;

		constructor(options) {
			super(options);
			this.state = options.saveState?.state ?? initial();
			this.version = options.saveState?.tableVersion ?? 0;
		}

		toSaveState() {
			return { ...super.toSaveState(), state: this.state, tableVersion: this.version };
		}

		viewFor() {
			return { ...this.toClient(), state: this.state, version: this.version };
		}

		actions = {
			/**
			 * Ops from a page, applied in order: all of them, or none when one is turned down
			 * @param {object|null} _player - Whose page, if seated
			 * @param {{ ops: object[] }} data - The ops
			 * @returns {{ version: number }} The table's version after them
			 */
			ops(_player, { ops } = {}) {
				if (!Array.isArray(ops) || ops.length > maxOps) refuse(`A change is a list of at most ${maxOps} ops`);

				let state = this.state;

				for (const op of ops) state = apply(state, op) ?? state;
				this.state = state;
				this.version++;

				return { version: this.version };
			},
		};
	};
