// What the docs' pictures show: made-up players, rooms and a drawing. Nobody real is in them.

// The address a phone would open, in place of this computer's own: one set aside for documentation (RFC 5737)
export const MADE_UP_ADDRESS = 'http://192.0.2.20:3000';

const player = (id, name) => ({ id, name });

const PLAYERS = {
	waffles: player('waffles', 'Waffles'),
	pickle: player('pickle', 'Pickle'),
	biscuit: player('biscuit', 'Biscuit'),
	noodle: player('noodle', 'Noodle'),
	gizmo: player('gizmo', 'Gizmo'),
	fox: player('fox', '🦊'),
	frog: player('frog', '🐸'),
	octopus: player('octopus', '🐙'),
};

// The game a phone is shown playing, and who this phone is in it
export const MOON_ROOM = 'moon1';
export const MOON_SEAT = 'fox';

const room = (id, name, seats, state = {}) => ({
	id,
	name,
	version: 1,
	options: { name },
	players: seats.map(seat => PLAYERS[seat]),
	secrets: {},
	state: { spots: {}, scores: {}, stars: [], ...state },
});

// The new game's save file: its rooms, with every animal and star where the picture wants it
export const MOON_SAVES = {
	games: Object.fromEntries(
		[
			room(MOON_ROOM, 'Everyone', ['fox', 'frog', 'octopus'], {
				spots: { fox: { x: 58, y: 62 }, frog: { x: 118, y: 30 }, octopus: { x: 96, y: 80 } },
				scores: { fox: 7, frog: 5, octopus: 4 },
				stars: [
					{ x: 28, y: 24 },
					{ x: 74, y: 40 },
					{ x: 138, y: 72 },
					{ x: 34, y: 84 },
					{ x: 92, y: 14 },
				],
			}),
			room('snack', 'Snack break', ['waffles', 'pickle']),
			room('couch', 'Couch vs couch', ['biscuit', 'noodle', 'gizmo']),
		].map(game => [game.id, game]),
	),
};

// Who plays Doodle Duel: the first to join draws first, and the second's phone is the other one shown
export const DOODLERS = [
	{ name: 'Waffles', face: 'fox' },
	{ name: 'Pickle', face: 'frog' },
	{ name: 'Biscuit', face: 'owl' },
];

// The word is always the first of the pack, whichever three the game offers
export const WORD_PACK = { name: 'Space', words: ['rocket', 'comet', 'planet'] };
export const WRONG_GUESSES = [
	[1, 'lighthouse'],
	[2, 'pencil'],
	[1, 'a crayon'],
];
export const HALF_TYPED = 'rock';

const INK = '#000000';
const line = (color, width, points, close) => ({ color, width, points: close ? [...points, points[0]] : points });
const fill = (color, x, y) => ({ fill: color, points: [[x, y]] });
const circle = (color, width, [x, y], r) =>
	line(
		color,
		width,
		Array.from({ length: 25 }, (_, at) => [
			x + r * Math.cos((at * Math.PI) / 12),
			y + r * Math.sin((at * Math.PI) / 12),
		]),
	);
const star = (x, y, r = 3) =>
	line(
		'#fdd835',
		1.2,
		Array.from({ length: 10 }, (_, at) => {
			const reach = at % 2 ? r * 0.45 : r;

			return [x + reach * Math.sin((at * Math.PI) / 5), y - reach * Math.cos((at * Math.PI) / 5)];
		}),
		true,
	);

// The rocket, stroke by stroke as a player's finger would send it, on Doodle Duel's 160 by 100 sheet
export const ROCKET = [
	line(INK, 1.2, [
		[80, 10],
		[74, 17],
		[69, 27],
		[67, 38],
		[67, 50],
		[69, 64],
		[91, 64],
		[93, 50],
		[93, 38],
		[91, 27],
		[86, 17],
		[80, 10],
	]),
	line(INK, 1.2, [
		[69, 27],
		[80, 29.5],
		[91, 27],
	]),
	line(
		INK,
		1.2,
		[
			[67, 46],
			[56, 60],
			[55, 73],
			[69, 64],
		],
		true,
	),
	line(
		INK,
		1.2,
		[
			[93, 46],
			[104, 60],
			[105, 73],
			[91, 64],
		],
		true,
	),
	circle(INK, 1.2, [80, 41], 6),
	fill('#e53935', 80, 20),
	fill('#c1c1c1', 73, 56),
	fill('#e53935', 60, 63),
	fill('#e53935', 100, 63),
	fill('#80deea', 80, 41),
	line('#fb8c00', 3.5, [
		[73, 68],
		[74, 78],
		[78, 73],
		[80, 88],
		[83, 73],
		[86, 79],
		[87, 68],
	]),
	line('#fdd835', 3.5, [
		[77, 68],
		[80, 77],
		[83, 68],
	]),
	star(30, 24),
	star(126, 40),
	star(40, 58, 2.4),
	star(136, 74, 2.4),
	circle('#6b6b6b', 1.2, [128, 18], 8),
	fill('#c1c1c1', 128, 18),
];
