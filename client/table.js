import { simpleId } from '../utils/identifiers.js';

import { act } from './actions.js';
import enterGame from './enterGame.js';
import socket from './socket.js';

// The ops this browser made that the table hasn't taken yet: kept, so a change made offline goes once it's back
const PENDING = 'wgf.table.pending';
const NO_ANSWER = 'No answer from the game';

// The table knows a change sent again by it
const changeId = () => simpleId(16);

const load = () => {
	try {
		// Kept by a version that numbered them from 1 in every browser: one's 1 would pass for another's
		return JSON.parse(localStorage.getItem(PENDING) ?? '[]').map(entry =>
			typeof entry.id === 'string' ? entry : { ...entry, id: changeId() },
		);
	} catch {
		return [];
	}
};

const keep = pending => {
	try {
		localStorage.setItem(PENDING, JSON.stringify(pending));
	} catch {
		// Not kept this time
	}
};

/**
 * Opens the server's open table (createTable, `table: true`) on this page: `onState(state)` hears the table as this
 * page sees it, the server's state with this page's own ops not yet taken applied over it, so a change shows the
 * moment it's made. An op the table turns down is taken back (and said, as any refused action is); one that got no
 * answer (offline) is kept in this browser and sent again when the connection is back, and made once if the table had
 * taken it after all.
 * @example
 * const table = await openTable({ apply, onState: state => draw(state) });
 * table.change({ kind: 'score', who: 'Ana', by: 1 });
 * @param {object} options - Options
 * @param {Function} options.apply - (state, op) => the state after it: the same function the table applies
 * @param {Function} [options.onState] - (state) whenever what this page sees changes
 * @returns {Promise<{ change: Function, state: object, pending: number, leave: Function }|null>} The table, or null
 *   when the server has none or can't be reached
 */
export const openTable = async ({ apply, onState } = {}) => {
	const found = await fetch('/table')
		.then(response => (response.ok ? response.json() : null))
		.catch(() => null);

	if (!found?.id) return null;

	let server = {};
	let pending = load();

	// An op apply turns down isn't drawn; it's still sent, for the server to answer and say why
	const applied = (state, { op }) => {
		try {
			return apply(state, op) ?? state;
		} catch {
			return state;
		}
	};
	const seen = () => pending.reduce(applied, structuredClone(server));
	const show = () => onState?.(seen());
	const settle = entry => {
		pending = pending.filter(kept => kept !== entry);
		keep(pending);
	};
	// Ops sent and not answered yet. The server's state comes before the answer, with the op already in it: drawn then,
	// with the op applied over it, the change would show twice
	const asked = new Set();
	const send = async entry => {
		asked.add(entry);

		const answer = await act('ops', { id: entry.id, ops: [entry.op] });

		asked.delete(entry);
		if (answer.ok || answer.error !== NO_ANSWER) settle(entry);
		show();
	};
	const resend = () => pending.forEach(send);

	const entered = await enterGame(found.id, {
		watch: true,
		gone: () => {},
		onState: view => {
			server = view.state ?? {};
			if (!asked.size) show();
		},
	});

	socket.addEventListener('open', resend);
	resend();

	return {
		/**
		 * Changes the table: shown here at once, then sent
		 * @param {object} op - The change, as apply takes it
		 */
		change: op => {
			const entry = { id: changeId(), op };

			pending.push(entry);
			keep(pending);
			show();
			send(entry);
		},
		get state() {
			return seen();
		},
		get pending() {
			return pending.length;
		},
		leave: () => {
			socket.removeEventListener('open', resend);
			entered.leave();
		},
	};
};
