#!/usr/bin/env bun
// The component library a game must have (the peer range) is the one the framework is developed and tested against:
// a peer floor below the dev version's lets a game run the framework on a library older than anything it was tried on.
const { peerDependencies, devDependencies } = await Bun.file(new URL('../package.json', import.meta.url)).json();
const floor = range => (/(\d+)\.(\d+)/.exec(range ?? '') ?? []).slice(1).map(Number);
const [peerMajor, peerMinor] = floor(peerDependencies['@vanilla-bean/components']);
const [devMajor, devMinor] = floor(devDependencies['@vanilla-bean/components']);

if (peerMajor !== devMajor || peerMinor < devMinor) {
	console.error(
		`The component library's peer range (${peerDependencies['@vanilla-bean/components']}) is below the one the framework is tested on (${devDependencies['@vanilla-bean/components']}): raise it with it`,
	);
	process.exit(1);
}
