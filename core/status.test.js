import { expect, test } from 'bun:test';

import Server from './Server.js';
import { isStatus, sampleStatus } from './status.js';

test('what a game reports is a status in the shape the watchers read, the sample too', () => {
	const server = {
		games: { a: { id: 'a', name: 'Room', players: new Map([['p', {}]]), options: {} } },
		clients: {},
		watchPath: '/watch/:gameId',
	};

	expect(isStatus(Server.prototype.statusReport.call(server))).toBe(true);
	expect(isStatus(sampleStatus)).toBe(true);
	expect(isStatus({ ...sampleStatus, rooms: [{ id: 1 }] })).toBe(false);
	expect(isStatus(null)).toBe(false);
});
