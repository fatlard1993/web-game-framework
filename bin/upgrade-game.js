#!/usr/bin/env bun
import { existsSync } from 'fs';
import { readFile, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parseArgs } from 'util';

// A game made from an older scaffold brought up to how a new one is made, each step only when it's missing, so running
// it again changes nothing:
//
//   upgrade-game [folder]
//
// - its CLAUDE.md imports the framework's GAME_RULES.md, the conventions that move with the framework
// - its package.json says what web-game-mother-hub needs to run it (webGame), its dev server restarts with --watch
//   rather than --hot, and it asks for at least the component library the framework needs

const OWN_PACKAGE = fileURLToPath(new URL('../package.json', import.meta.url));
const RULES = '@node_modules/@fatlard1993/web-game-framework/GAME_RULES.md';

// The lowest version a ^ or ~ range or a plain version allows, as numbers
const floorOf = range => (/(\d+)\.(\d+)\.(\d+)/.exec(range ?? '') ?? []).slice(1).map(Number);
const below = (a, b) => {
	for (let at = 0; at < 3; at++) if (a[at] !== b[at]) return (a[at] ?? 0) < (b[at] ?? 0);

	return false;
};

/**
 * Brings a game up to the scaffold's conventions
 * @param {string} folder - The game's folder
 * @returns {Promise<string[]>} What was changed, in words
 */
export const upgradeGame = async folder => {
	const root = resolve(folder);
	const done = [];
	const claudePath = join(root, 'CLAUDE.md');
	const claude = await readFile(claudePath, 'utf8').catch(() => null);

	if (claude !== null && !claude.includes('GAME_RULES.md')) {
		await writeFile(
			claudePath,
			`${claude.trimEnd()}\n\n## The framework's rules\n\nHow a game on the framework is written, its kits and what makes it feel good, kept as current as the framework itself; where a section above says otherwise, this is newer:\n\n${RULES}\n`,
		);
		done.push("CLAUDE.md imports the framework's GAME_RULES.md");
	}

	const packagePath = join(root, 'package.json');
	const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
	const before = JSON.stringify(pkg);

	if (!pkg.webGame) {
		pkg.webGame = {
			title: pkg.name,
			entry: existsSync(join(root, 'server.js')) ? 'server.js' : (pkg.main ?? 'server.js'),
			portVia: 'env',
			...(existsSync(join(root, 'data/games.json')) && { database: 'data/games.json' }),
		};
		done.push('package.json says what the hub needs to run it (webGame)');
	}
	if (pkg.scripts?.dev?.includes('bun --hot')) {
		pkg.scripts.dev = pkg.scripts.dev.replace('bun --hot', 'bun --watch');
		done.push('its dev server restarts with --watch');
	}

	const needed = JSON.parse(await readFile(OWN_PACKAGE, 'utf8')).peerDependencies['@vanilla-bean/components'];
	const asked = pkg.dependencies?.['@vanilla-bean/components'];

	if (asked && below(floorOf(asked), floorOf(needed))) {
		pkg.dependencies['@vanilla-bean/components'] = needed;
		done.push(`it asks for the component library at ${needed}`);
	}
	if (JSON.stringify(pkg) !== before) await writeFile(packagePath, `${JSON.stringify(pkg, null, '\t')}\n`);

	return done;
};

if (import.meta.main) {
	const { positionals } = parseArgs({ allowPositionals: true });

	try {
		const done = await upgradeGame(positionals[0] ?? '.');

		console.log(done.length ? done.map(line => `- ${line}`).join('\n') : 'Already up to date');
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}
}
