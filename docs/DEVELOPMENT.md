# Working on the framework

```sh
git clone https://github.com/fatlard1993/web-game-framework.git
cd web-game-framework
bun install
bun test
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

## Before a push

The pre-push hook, set up by `bun install`, runs these:

- lint, the tests, and the formatting (`bun run format` fixes it);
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
