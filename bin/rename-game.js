#!/usr/bin/env bun
import { readFile, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { parseArgs } from 'util';

// A game's title, wherever it shows: its page's title, its web manifest, the heading of its README and CLAUDE.md, and
// the webGame entry of its package.json that web-game-mother-hub reads.
//
//   rename-game "<title>" [folder]

const html = value =>
	String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const edits = {
	'client/index.html': (text, title) => text.replace(/<title>[\s\S]*?<\/title>/, `<title>${html(title)}</title>`),
	'client/manifest.json': (text, title) => {
		const manifest = JSON.parse(text);

		manifest.name = title;
		manifest.short_name = title;

		return `${JSON.stringify(manifest, null, '\t')}\n`;
	},
	'README.md': (text, title) => text.replace(/^# .*$/m, `# ${title}`),
	'CLAUDE.md': (text, title) => text.replace(/^# .*$/m, `# ${title}`),
	'package.json': (text, title) => {
		const pkg = JSON.parse(text);

		if (!pkg.webGame) return text;
		pkg.webGame.title = title;

		return `${JSON.stringify(pkg, null, '\t')}\n`;
	},
};

/**
 * Gives a game a new title everywhere it shows. Files it doesn't have are left alone.
 * @param {string} folder - The game's folder
 * @param {string} title - What it's called now
 * @returns {Promise<string[]>} The files changed
 */
export const renameGame = async (folder, title) => {
	const named = String(title ?? '').trim();

	if (!named) throw new Error('Say what the game is called');

	const changed = [];

	for (const [file, edit] of Object.entries(edits)) {
		const path = join(resolve(folder), file);
		const text = await readFile(path, 'utf8').catch(() => null);

		if (text === null) continue;

		const renamed = edit(text, named);

		if (renamed === text) continue;
		await writeFile(path, renamed);
		changed.push(file);
	}

	return changed;
};

if (import.meta.main) {
	const { positionals } = parseArgs({ allowPositionals: true });

	if (!positionals[0]) {
		console.error('Usage: rename-game "<title>" [folder]');
		process.exit(2);
	}

	try {
		const changed = await renameGame(positionals[1] ?? '.', positionals[0]);

		console.log(changed.length ? `Renamed in ${changed.join(', ')}` : 'Nothing to rename');
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}
}
