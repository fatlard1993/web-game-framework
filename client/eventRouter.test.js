class QuietSocket extends EventTarget {
	readyState = 0;
	send() {}
	close() {}
}

describe("a game's events, checked", () => {
	const RealSocket = globalThis.WebSocket;
	const env = process.env.NODE_ENV;
	let createClientEventRouter;

	beforeAll(async () => {
		globalThis.WebSocket = QuietSocket;
		({ default: createClientEventRouter } = await import('./eventRouter.js'));
	});

	afterAll(() => {
		globalThis.WebSocket = RealSocket;
		process.env.NODE_ENV = env;
	});

	test('the declared events nothing handles are named, so a test can expect none', () => {
		const router = createClientEventRouter({ events: ['alienWoke', 'tradeFailed', 'player:moved'] });

		router.on('alienWoke', () => {});
		router.on('player:*', () => {});

		expect(router.unhandled()).toEqual(['tradeFailed']);
		router.destroy();
	});
});

test("in development a broadcast the game didn't declare is said once", async () => {
	const { default: Game } = await import('../core/Game.js');
	const warned = [];
	const env = process.env.NODE_ENV;

	class Mine extends Game {
		static events = ['moved'];
	}
	process.env.NODE_ENV = 'development';
	try {
		const game = new Mine({
			server: { games: {}, socketBroadcast() {} },
			logger: { info() {}, debug() {}, error() {}, warning: message => warned.push(message) },
		});

		game.broadcast('moved', {});
		game.broadcast('exploded', {});
		game.broadcast('exploded', {});
		game.addPlayer('Ada');
		game.dispose();
	} finally {
		process.env.NODE_ENV = env;
	}

	expect(warned).toEqual(['Broadcast "exploded" isn\'t in the game\'s events']);
});
