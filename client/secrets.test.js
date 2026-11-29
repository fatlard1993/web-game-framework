import { forgetSeat, keepName, keepSeat, keepSecret, lastName, secretOf, seatOf } from './secrets.js';

describe("this browser's seats", () => {
	beforeEach(() => localStorage.clear());

	test('a seat kept is the player in that game, and forgetting it forgets its secret too', () => {
		keepSeat('g1', 'p1');
		keepSecret('p1', 's1');

		expect(seatOf('g1')).toBe('p1');
		forgetSeat('g1');
		expect(seatOf('g1')).toBeUndefined();
		expect(secretOf('p1')).toBeUndefined();
	});

	test('a seat kept the old way, as localStorage[gameId], is read, and moved over when kept again', () => {
		localStorage.setItem('g2', 'old');

		expect(seatOf('g2')).toBe('old');
		keepSeat('g2', 'old');
		expect(localStorage.getItem('g2')).toBe(null);
		expect(seatOf('g2')).toBe('old');
	});

	test("the last name joined with is kept, the old 'lastName' read until then", () => {
		expect(lastName()).toBe('');
		localStorage.setItem('lastName', 'Ada');
		expect(lastName()).toBe('Ada');
		keepName('Grace');
		expect(lastName()).toBe('Grace');
	});
});
