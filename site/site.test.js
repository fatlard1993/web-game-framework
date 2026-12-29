import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildSite } from '@vanilla-bean/components/app/docsSite';

import { site } from './site.js';

const root = join(import.meta.dir, '..');

describe('the docs site', () => {
	let outdir;
	let pages;

	// The build throws on a link to no page or section, and on a picture that isn't there
	beforeAll(async () => {
		outdir = mkdtempSync(join(tmpdir(), 'docs-site-'));
		pages = await buildSite(site, { root, shell: join(root, 'site/index.html'), outdir });
	});

	afterAll(() => rmSync(outdir, { recursive: true, force: true }));

	test('every page is built', () => {
		for (const { route } of pages)
			expect(readFileSync(join(outdir, route, 'index.html'), 'utf8')).toContain('<main id="plain-page">');
	});

	test("every file in docs/ is a page, and the README's Learn more names every page", () => {
		const sources = pages.map(({ source }) => source);
		const learnMore = readFileSync(join(root, 'README.md'), 'utf8').split('## Learn more')[1];
		const docs = readdirSync(join(root, 'docs')).filter(name => name.endsWith('.md'));

		expect(docs.filter(name => !sources.includes(`docs/${name}`))).toEqual([]);
		expect(sources.filter(source => source !== 'README.md' && !learnMore.includes(`](${source})`))).toEqual([]);
	});

	test('a link to a file on GitHub names one the repository has', () => {
		const files = pages.flatMap(({ html }) =>
			[...html.matchAll(new RegExp(`href="${site.repository}/(?:blob|tree)/main/([^"#]+)`, 'g'))].map(
				([, file]) => file,
			),
		);

		expect(files.length).toBeGreaterThan(0);
		expect(files.filter(file => !existsSync(join(root, file)))).toEqual([]);
	});

	test('every picture in docs/img is shown somewhere, and each says what it shows', () => {
		const written = pages.map(({ source }) => readFileSync(join(root, source), 'utf8'));
		const pictures = written.flatMap(markdown => [
			...[...markdown.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map(([, alt, src]) => ({ alt, src })),
			...[...markdown.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)].map(([, src, alt]) => ({ alt, src })),
		]);
		const shown = new Set(pictures.map(({ src }) => src.split('/').at(-1)));

		expect(pictures.filter(({ alt }) => !alt.trim())).toEqual([]);
		expect(readdirSync(join(root, 'docs/img')).filter(name => !shown.has(name))).toEqual([]);
	});

	// npm shows the README with its links going to GitHub, where a path is looked for from the top of the repository
	test("the README's own links are to files that are there, for npm", () => {
		const readme = readFileSync(join(root, 'README.md'), 'utf8');
		const paths = [...readme.matchAll(/(?:\]\(|src=")(?!https?:|#)([^)"#]+)/g)].map(([, path]) => path);

		expect(paths.length).toBeGreaterThan(0);
		expect(paths.filter(path => path.startsWith('/') || !existsSync(join(root, path)))).toEqual([]);
	});
});
