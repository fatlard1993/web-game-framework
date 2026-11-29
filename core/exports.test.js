import { expect, test } from 'bun:test';

import * as root from '../index.js';
import * as core from './index.js';

// What a game imports from the package itself: everything core has, so neither entry lags the other
test('the package exports everything core does', () => {
	for (const name of Object.keys(core)) expect(root[name]).toBe(core[name]);
});
