import { mkdtemp, rm, writeFile, readFile, mkdir } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { afterEach, expect, test } from 'bun:test';

import { dataPath } from './dataPath.js';

const was = { cwd: process.cwd(), data: process.env.GAME_DATA };
let dir;

afterEach(async () => {
	process.chdir(was.cwd);
	if (was.data === undefined) delete process.env.GAME_DATA;
	else process.env.GAME_DATA = was.data;
	await rm(dir, { recursive: true, force: true });
});

test("a game's own file is in data/, and a working copy's in GAME_DATA, started from the live one", async () => {
	dir = await mkdtemp(join(tmpdir(), 'wgf-data-'));
	process.chdir(dir);
	await mkdir('data');
	await writeFile('data/scores.json', '{"live":true}');

	delete process.env.GAME_DATA;
	expect(dataPath('scores.json')).toBe(join('data', 'scores.json'));

	process.env.GAME_DATA = join(dir, 'working');
	const mine = dataPath('scores.json');

	expect(mine).toBe(join(dir, 'working', 'scores.json'));
	expect(await readFile(mine, 'utf8')).toBe('{"live":true}');

	await writeFile(mine, '{"live":false}');
	dataPath('scores.json');
	expect(await readFile('data/scores.json', 'utf8')).toBe('{"live":true}');
});
