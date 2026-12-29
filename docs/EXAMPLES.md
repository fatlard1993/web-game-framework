# Games made with it

Three finished games by the framework's author, all public, and one small example. Each README says how to play and how to run it.

## Doodle Duel

![Doodle Duel on a TV and two phones: one player draws a rocket, another is typing a guess](img/playing.png)

Take turns drawing a word while everyone else races to type it, or design T-shirts and vote for the best. [fatlard1993/doodle-duel](https://github.com/fatlard1993/doodle-duel)

Read it for:

- **Secrets in a view.** The word, the choices and the length of the word each reach only the pages they should: `publicState` in `Game.js`.
- **Phones as remotes.** What `client/Play.js` leaves out, and which sounds it keeps, while a TV watches.
- **A computer player** to practice with, in `bot.js`.
- **Private games** joined by typing a code, in `lobby.js`.
- **A look of its own.** `client/look.js` sets the theme's colors and fonts before anything is drawn, so the framework's dialogs and bars take them too.

## Stick Men Wars

Draw an army of stick men, catapults and all, and watch it fight, or draw one gladiator and send it to the arena. [fatlard1993/stick-wars](https://github.com/fatlard1993/stick-wars)

Read it for:

- **A TV nobody touches**, which finds a game worth showing and moves on: `client/Tv.js`.
- **Files that outlive a game**: an armory and a hall of fame, kept with `dataPath`.
- **Routes of its own** beside the framework's, in `server.js`.

## Mic Drop

A rap battle: everyone fills in the blanks, and a robot raps it back. [fatlard1993/mic-drop](https://github.com/fatlard1993/mic-drop)

Read it for:

- **A round in phases**, each with a clock, a screen and its own rules about who may do what.
- **Moments felt in the hand**: a different buzz and color for each, in `client/buzz.js`.

Its voices need a speech service of your own. Without one, the raps are text.

## The new game

What `new-game` makes is an example too, and the shortest: one field, a few animals, stars to catch. [Getting started](GETTING_STARTED.md) walks through it, and it's in [scaffold/](https://github.com/fatlard1993/web-game-framework/tree/main/scaffold).

## Clicker game

[examples/clicker-game](https://github.com/fatlard1993/web-game-framework/tree/main/examples/clicker-game), in this repository, is an older example written with [broadcasts](STREAMING.md) and routes of its own, from before actions and views. Start from the new game rather than from this one.
