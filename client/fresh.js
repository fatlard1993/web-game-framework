// A page left open on a phone keeps the build it loaded; the server's page is rebuilt under it (the house's copy brought
// up to date) and the page drifts out of step with its server. stayFresh reloads it onto the new build, at a moment
// that loses nothing.

const BUILD_PATH = '/.well-known/web-game-build';

/**
 * Keeps this page on the build the server serves: asked now and then and when the page comes back into view, and
 * reloaded once a newer build is up, unless `isBusy()` says not now (a drawing half done, a turn being typed), when it
 * waits and asks again.
 * @example stayFresh({ isBusy: () => pad.drawing });
 * @param {object} [options] - Options
 * @param {Function} [options.isBusy] - () => whether reloading now would lose something
 * @param {number} [options.every] - How often to ask, in ms (default 60000)
 * @param {Function} [options.reload] - What reloading is (default location.reload)
 * @returns {Function} stop() to stop asking
 */
export const stayFresh = ({ isBusy = () => false, every = 60_000, reload = () => window.location.reload() } = {}) => {
	let loaded;
	let stopped = false;

	const check = async () => {
		if (stopped) return;

		const build = await fetch(BUILD_PATH, { cache: 'no-store' })
			.then(response => (response.ok ? response.json() : null))
			.then(answer => answer?.build ?? null)
			.catch(() => null);

		if (!build) return;
		if (loaded === undefined) loaded = build;
		else if (build !== loaded && !isBusy()) reload();
	};
	const seen = () => document.visibilityState === 'visible' && check();
	const timer = setInterval(check, every);

	document.addEventListener('visibilitychange', seen);
	check();

	return () => {
		stopped = true;
		clearInterval(timer);
		document.removeEventListener('visibilitychange', seen);
	};
};
