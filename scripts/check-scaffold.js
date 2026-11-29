#!/usr/bin/env bun
// Before a push: a game made from the scaffold, on this checkout of the framework, installs, passes its tests and
// builds its page. The framework's own tests skip the scaffold (it runs in a game made from it), so this is what
// catches a framework change that breaks every new game, and a scaffold that no longer matches the framework.
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

import { newGame } from '../bin/new-game.js';

const run = async (cwd, ...command) => {
	const child = Bun.spawn(command, { cwd, stdout: 'inherit', stderr: 'inherit', env: { ...process.env, CI: '1' } });

	if ((await child.exited) !== 0) throw new Error(`${command.join(' ')} failed in the scaffolded game`);
};

const scratch = await mkdtemp(join(tmpdir(), 'wgf-scaffold-'));

try {
	const { folder } = await newGame(join(scratch, 'check'), { framework: `file:${resolve(import.meta.dir, '..')}` });

	await run(folder, 'bun', 'install', '--silent');
	await run(folder, 'bun', 'test');
	await run(folder, 'bun', 'run', 'build');
	console.log('The scaffold installs, tests and builds on this framework');
} finally {
	await rm(scratch, { recursive: true, force: true });
}
