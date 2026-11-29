// Each player's secret, as the server gave it when they joined: kept in this browser, and what speaks for that player
// (presence, actions, joining again, leaving). Without one (a player from before secrets), nothing is sent.
const KEY = 'wgf.secret.';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

export const secretOf = playerId => (playerId && storage()?.getItem(`${KEY}${playerId}`)) || undefined;

export const keepSecret = (playerId, secret) => {
	if (playerId && secret) storage()?.setItem(`${KEY}${playerId}`, secret);
};

export const forgetSecret = playerId => playerId && storage()?.removeItem(`${KEY}${playerId}`);

// Which player this browser is in each game: kept by joining, read by entering, forgotten by leaving or a game gone.
// Games before this kept it as localStorage[gameId], read still and moved over.
const SEAT = 'wgf.seat.';
const NAME = 'wgf.name';

/**
 * @param {string} gameId - The game
 * @returns {string|undefined} The player this browser is in it, if any
 */
export const seatOf = gameId => {
	const kept = storage();

	if (!gameId || !kept) return undefined;

	return kept.getItem(`${SEAT}${gameId}`) ?? kept.getItem(gameId) ?? undefined;
};

export const keepSeat = (gameId, playerId) => {
	if (!gameId || !playerId) return;
	storage()?.setItem(`${SEAT}${gameId}`, playerId);
	storage()?.removeItem(gameId);
};

/** The seat in a game forgotten, and the secret that spoke for it */
export const forgetSeat = gameId => {
	forgetSecret(seatOf(gameId));
	storage()?.removeItem(`${SEAT}${gameId}`);
	storage()?.removeItem(gameId);
};

/** @returns {string} The name this browser joined with last ('' for none), to fill in next time */
export const lastName = () => storage()?.getItem(NAME) ?? storage()?.getItem('lastName') ?? '';

export const keepName = name => name && storage()?.setItem(NAME, name);

/** @returns {string[]} The games this browser holds a seat in */
export const seatedGames = () => {
	const kept = storage();

	if (!kept) return [];

	return Array.from({ length: kept.length }, (_, at) => kept.key(at))
		.filter(key => key?.startsWith(SEAT))
		.map(key => key.slice(SEAT.length));
};
