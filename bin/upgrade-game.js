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
// - it depends on the framework by its published name, @vanilla-bean/web-game-framework, at this release's range, and
//   its files import it by that name
// - its package.json says what web-game-mother-hub needs to run it (webGame), its dev server restarts with --watch
//   rather than --hot, and it asks for at least the component library the framework needs

const OWN_PACKAGE = fileURLToPath(new URL('../package.json', import.meta.url));
const NAME = '@vanilla-bean/web-game-framework';
// What the framework was called before it was published
const OLD_NAME = '@fatlard1993/web-game-framework';
const RULES = `@node_modules/${NAME}/GAME_RULES.md`;
// A game's own files that may name the framework: never its dependencies or builds
const SOURCES = new Bun.Glob('**/*.{js,mjs,md}');
const SKIP = /(^|\/)(node_modules|build|dist|data|\.git)\//;

// The lowest version a ^ or ~ range or a plain version allows, as numbers
const floorOf = range => (/(\d+)\.(\d+)\.(\d+)/.exec(range ?? '') ?? []).slice(1).map(Number);
const below = (a, b) => {
	for (let at = 0; at < 3; at++) if (a[at] !== b[at]) return (a[at] ?? 0) < (b[at] ?? 0);

	return false;
};

// What the game is called where people see it: its manifest's name, else its page's title, else its package's name
const titleOf = async (root, pkg) => {
	const manifest = await readFile(join(root, 'client/manifest.json'), 'utf8')
		.then(JSON.parse)
		.catch(() => null);
	const page = await readFile(join(root, 'client/index.html'), 'utf8').catch(() => '');
	const title = /<title>([^<]*)<\/title>/
		.exec(page)?.[1]
		?.trim()
		.replace(/&(amp|lt|gt|quot|#39);/g, (whole, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]);

	return manifest?.name || title || pkg.name;
};

/**
 * Brings a game up to the scaffold's conventions
 * @param {string} folder - The game's folder
 * @returns {Promise<string[]>} What was changed, in words
 */
export const upgradeGame = async folder => {
	const root = resolve(folder);
	const done = [];
	const own = JSON.parse(await readFile(OWN_PACKAGE, 'utf8'));
	let renamed = 0;

	for await (const file of SOURCES.scan({ cwd: root, dot: false })) {
		if (SKIP.test(file)) continue;

		const path = join(root, file);
		const text = await readFile(path, 'utf8');

		if (!text.includes(OLD_NAME)) continue;
		await writeFile(path, text.replaceAll(OLD_NAME, NAME));
		renamed++;
	}
	if (renamed) done.push(`${renamed} file${renamed === 1 ? '' : 's'} import the framework as ${NAME}`);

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

	if (pkg.dependencies?.[OLD_NAME]) {
		delete pkg.dependencies[OLD_NAME];
		pkg.dependencies = Object.fromEntries(
			Object.entries({ ...pkg.dependencies, [NAME]: `^${own.version}` }).sort(([a], [b]) => a.localeCompare(b)),
		);
		done.push(`it depends on ${NAME} at ^${own.version}`);
	}
	// Only a game shaped as the scaffold makes one (server.js, its port from PORT): another shape says its own
	if (!pkg.webGame && existsSync(join(root, 'server.js'))) {
		pkg.webGame = {
			title: await titleOf(root, pkg),
			entry: 'server.js',
			portVia: 'env',
			...(existsSync(join(root, 'data/games.json')) && { database: 'data/games.json' }),
		};
		done.push('package.json says what the hub needs to run it (webGame)');
	}
	if (pkg.scripts?.dev?.includes('bun --hot')) {
		pkg.scripts.dev = pkg.scripts.dev.replace('bun --hot', 'bun --watch');
		done.push('its dev server restarts with --watch');
	}

	const needed = own.peerDependencies['@vanilla-bean/components'];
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
