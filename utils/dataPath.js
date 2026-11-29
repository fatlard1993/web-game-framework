import { copyFileSync, existsSync, mkdirSync } from 'fs';
import path from 'path';

/**
 * Where a game keeps one of its own files (a store of its own beside the saved games): in `data/`, or, for a working
 * copy run beside the game's live one (paude's arcade, as it's built), in the folder GAME_DATA names, started from a
 * copy of the live file the first time so the two never write over each other's.
 * @example new Database({ filePath: dataPath('gladiators.json') })
 * @param {string} file - The file's name, like 'scores.json'
 * @returns {string} Its path
 */
export const dataPath = file => {
	const live = path.join('data', file);
	const own = process.env.GAME_DATA;

	if (!own) return live;

	const mine = path.join(own, file);

	if (!existsSync(mine) && existsSync(live)) {
		mkdirSync(path.dirname(mine), { recursive: true });
		copyFileSync(live, mine);
	}

	return mine;
};
