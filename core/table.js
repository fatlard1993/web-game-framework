import { refuse } from './actions.js';
import Game from './Game.js';

// How many of the changes it took a table remembers, so one sent again isn't made again
const REMEMBERED = 1000;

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
			this.taken = options.saveState?.taken ?? [];
		}

		toSaveState() {
			return { ...super.toSaveState(), state: this.state, tableVersion: this.version, taken: this.taken };
		}

		viewFor() {
			return { ...this.toClient(), state: this.state, version: this.version };
		}

		actions = {
			/**
			 * Ops from a page, applied in order: all of them, or none when one is turned down. A change with the `id` of one
			 * already taken is answered, and not made again: its page never heard the first answer
			 * @param {object|null} _player - Whose page, if seated
			 * @param {{ ops: object[], id: string }} data - The ops, and the change's own id, if it may be sent again
			 * @returns {{ version: number }} The table's version after them
			 */
			ops(_player, { ops, id } = {}) {
				if (!Array.isArray(ops) || ops.length > maxOps) refuse(`A change is a list of at most ${maxOps} ops`);
				if (id !== undefined && (typeof id !== 'string' || id.length > 64)) refuse("A change's id is a short string");
				if (id && this.taken.includes(id)) return { version: this.version };

				let state = this.state;

				for (const op of ops) state = apply(state, op) ?? state;
				this.state = state;
				this.version++;
				if (id) this.taken = [...this.taken, id].slice(-REMEMBERED);

				return { version: this.version };
			},
		};
	};
