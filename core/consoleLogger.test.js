import { afterEach, beforeEach, expect, jest, spyOn, test } from 'bun:test';

import consoleLogger from './consoleLogger.js';

const nodeEnv = process.env.NODE_ENV;
let warn;
let log;

beforeEach(() => {
	warn = spyOn(console, 'warn').mockImplementation(() => {});
	log = spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
	process.env.NODE_ENV = nodeEnv;
	jest.restoreAllMocks();
});

test('in development warnings are said unless a verbosity says otherwise, and nothing chattier is', () => {
	process.env.NODE_ENV = 'development';
	consoleLogger().warning('a typo');
	consoleLogger({ verbosity: undefined }).info('a game was saved');
	expect(warn).toHaveBeenCalledTimes(1);
	expect(log).not.toHaveBeenCalled();

	consoleLogger({ verbosity: 0 }).warning('asked for quiet');
	expect(warn).toHaveBeenCalledTimes(1);
});

test('elsewhere warnings wait for verbosity 2', () => {
	process.env.NODE_ENV = 'production';
	consoleLogger().warning('unsaid');
	consoleLogger({ verbosity: 1 }).warning('unsaid');
	expect(warn).not.toHaveBeenCalled();
	consoleLogger({ verbosity: 2 }).warning('said');
	expect(warn).toHaveBeenCalledTimes(1);
});
