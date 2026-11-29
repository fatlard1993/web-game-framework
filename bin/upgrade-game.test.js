import { mkdtemp, mkdir, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { newGame } from './new-game.js';
import { renameGame } from './rename-game.js';
import { upgradeGame } from './upgrade-game.js';

const made = [];
const scratch = async () => {
	const folder = await mkdtemp(join(tmpdir(), 'upgrade-game-'));

	made.push(folder);

	return folder;
};

afterEach(async () => {
	await Promise.all(made.splice(0).map(folder => rm(folder, { recursive: true, force: true })));
});

test("an old game is brought up to the scaffold's ways once, and running it again changes nothing", async () => {
	const folder = await scratch();

	await mkdir(join(folder, 'data'));
	await writeFile(join(folder, 'data/games.json'), '{}');
	await writeFile(join(folder, 'server.js'), '');
	await mkdir(join(folder, 'client'));
	await writeFile(join(folder, 'client/index.html'), '<title>Old &amp; Gold</title>');
	await writeFile(join(folder, 'CLAUDE.md'), '# old\n\nNotes.\n');
	await writeFile(join(folder, 'Game.js'), "import { Game } from '@fatlard1993/web-game-framework';\n");
	await mkdir(join(folder, 'node_modules/x'), { recursive: true });
	await writeFile(join(folder, 'node_modules/x/a.js'), "import '@fatlard1993/web-game-framework';\n");
	await writeFile(
		join(folder, 'package.json'),
		JSON.stringify({
			name: 'old',
			scripts: { dev: 'NODE_ENV=development bun --hot server.js' },
			dependencies: {
				'@fatlard1993/web-game-framework': 'github:fatlard1993/web-game-framework#b640ec9',
				'@vanilla-bean/components': '^7.0.2',
			},
		}),
	);

	const done = await upgradeGame(folder);
	const pkg = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));

	expect(done).toHaveLength(6);
	expect(await readFile(join(folder, 'Game.js'), 'utf8')).toContain('@vanilla-bean/web-game-framework');
	expect(await readFile(join(folder, 'node_modules/x/a.js'), 'utf8')).toContain('@fatlard1993/web-game-framework');
	expect(pkg.dependencies['@fatlard1993/web-game-framework']).toBeUndefined();
	expect(pkg.dependencies['@vanilla-bean/web-game-framework']).toMatch(/^\^0\./);
	expect(await readFile(join(folder, 'CLAUDE.md'), 'utf8')).toContain('GAME_RULES.md');
	expect(pkg.webGame).toEqual({ title: 'Old & Gold', entry: 'server.js', portVia: 'env', database: 'data/games.json' });
	expect(Object.keys(pkg.dependencies)).toEqual(['@vanilla-bean/components', '@vanilla-bean/web-game-framework']);
	expect(pkg.scripts.dev).toBe('NODE_ENV=development bun --watch server.js');
	expect(pkg.dependencies['@vanilla-bean/components']).toMatch(/^\^7\.(1\d|[2-9]\d)\./);
	expect(await upgradeGame(folder)).toEqual([]);
});

test("a new game's title is changed everywhere it shows", async () => {
	const folder = join(await scratch(), 'g');

	await newGame(folder, { title: 'First' });
	const changed = await renameGame(folder, 'Mic & Drop');

	expect(changed.sort()).toEqual([
		'CLAUDE.md',
		'README.md',
		'client/index.html',
		'client/manifest.json',
		'package.json',
	]);
	expect(await readFile(join(folder, 'client/index.html'), 'utf8')).toContain('<title>Mic &amp; Drop</title>');
	expect(JSON.parse(await readFile(join(folder, 'client/manifest.json'), 'utf8')).short_name).toBe('Mic & Drop');
	expect((await readFile(join(folder, 'README.md'), 'utf8')).startsWith('# Mic & Drop\n')).toBe(true);
	expect(JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')).webGame.title).toBe('Mic & Drop');
});

test('a game of another shape (server/index.js) is left to say its own webGame', async () => {
	const folder = await scratch();

	await mkdir(join(folder, 'server'));
	await writeFile(join(folder, 'server/index.js'), '');
	await writeFile(join(folder, 'package.json'), JSON.stringify({ name: 'house', dependencies: {} }));
	await upgradeGame(folder);

	expect(JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')).webGame).toBeUndefined();
});
