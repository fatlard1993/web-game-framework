# Working on the framework

```sh
git clone https://github.com/fatlard1993/web-game-framework.git
cd web-game-framework
bun install
bun run test
bun run lint
```

## Where things are

| Folder      | What's in it                                                |
| ----------- | ----------------------------------------------------------- |
| `core/`     | The server's half: `Server`, `Game`, saving, the open table |
| `client/`   | The page's half, with no drawing in it                      |
| `ui/`       | What it draws: the lobby, the stage, the join card          |
| `utils/`    | Ids, ports and data paths                                   |
| `scaffold/` | What `new-game` copies                                      |
| `bin/`      | `new-game`, `rename-game` and `upgrade-game`                |
| `examples/` | A small game run against this checkout                      |
| `lld/`      | What was decided and why, checked as tests                  |

## Why it works the way it does

`lld/` has a document for each part of the framework whose rules a game leans on: [what a page is told](../lld/views.lld.md), [who is here](../lld/presence.lld.md), [rooms](../lld/rooms.lld.md), [saves](../lld/saves.lld.md), [a page on a game](../lld/page.lld.md) and [an open table](../lld/table.lld.md). Each says what was decided and why, and its claims run as tests, with [lldtdd](https://fatlard1993.github.io/lldtdd/), against a real server with real sockets to it. A change to one is a change to the design, and its commit says why.

`bun run test` runs them after the tests, and `bun run lld` alone. To run one, name it: `bunx lldtdd run lld/views.lld.md`. It takes one name and ignores any after it. Keep each claim on one line, since only its first line is read.

## Before a push

The pre-push hook, set up by `bun install`, runs these:

- lint, the tests, the documents in `lld/`, and the formatting (`bun run format` fixes it);
- that games are asked for the same version of the component library this is tested on;
- `bun run check:scaffold`, which makes a new game on this checkout, installs it, runs its tests and builds it.

## Trying a change in a game

```sh
bun bin/new-game.js /tmp/try --framework "file:$PWD"
```

A `file:` dependency is a copy, so install again after a change here. If a game's colors don't reach the framework's bars and dialogs, it has two copies of the component library, one of them under the framework's own `node_modules`: bring the game's version up to the one this asks for.

## These docs

The site is this repository's README, `docs/`, `ui/README.md` and `GAME_RULES.md`, built into plain pages by the component library's `docsSite`:

```sh
bun run build:site --pages http://localhost:8000/web-game-framework/
```

It goes into `site/build`, and the build stops at a link that leads nowhere or a picture that isn't there. Pushing to `main` publishes it. `site/site.js` lists the pages; a new one goes there and in the README's Learn more, and a test says if either is missed.

`bun run screenshots` retakes every picture, or the ones you name. It needs Chrome and the network: the pictures are of a game fresh from `scaffold/` and of Doodle Duel at a commit named in `scripts/screenshots.js`, both run on this checkout, from a temporary folder with made-up players.
