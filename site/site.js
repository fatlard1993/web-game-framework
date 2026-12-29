const doc = name => ({ source: `docs/${name}.md` });

/** This repository as a docs site: what the component library's buildSite needs to know about it. */
export const site = {
	name: 'web-game-framework',
	title: 'web-game-framework: multiplayer web games, joined from a phone',
	repository: 'https://github.com/fatlard1993/web-game-framework',
	address: 'https://fatlard1993.github.io/web-game-framework/',
	preview: 'docs/img/playing.png',
	groups: [
		{
			title: 'Start here',
			pages: [{ source: 'README.md' }, doc('GETTING_STARTED'), doc('EXAMPLES')],
		},
		{
			title: 'Making a game',
			pages: [
				doc('THE_GAME'),
				doc('THE_PAGE'),
				doc('LOBBY'),
				doc('TV'),
				doc('SAVING'),
				doc('OPEN_TABLE'),
				doc('STREAMING'),
				{ source: 'GAME_RULES.md', route: 'game-rules/', title: 'What makes it feel good' },
				{ source: 'ui/README.md' },
			],
		},
		{ title: 'Running it', pages: [doc('HOSTING'), doc('DEVELOPMENT')] },
	],
};
