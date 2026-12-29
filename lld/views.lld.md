# What a page is told

> core/Server.js

**companion:** `lld/room.js`

The rules run on the server, and a page only draws what it's sent. So what a page is sent is where a game keeps its secrets: a hand of cards sent to every phone, with each page trusted not to show it, is one anyone can read. Each page gets a view made for the player it belongs to, and has to prove which player that is before it gets one.

The claims run a real server, and pages that are real sockets to it. The game is one of cards, whose `viewFor` gives a player their own hand and only the size of everyone else's.

## A page is sent its own player's view

`viewFor(playerId)` is asked once for each page, not once for the game, and what it leaves out never leaves the server.

- after a change every page on the game has a view of its own; a card in one hand reaches no other page
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await room.watch() captures tv then await waffles.act("take", { card: "queen" }) then await room.settled() -> waffles.view.mine[0] === "queen" && [pickle, tv].every(page => page.view.held[waffles.player.id] === 1 && !JSON.stringify(page.heard).includes("queen"))
- a page on another game, or in the lobby, is sent no view of this one
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle", room.another()) captures elsewhere then await room.lobby() captures lobby then await room.quiet() then await waffles.act("take", { card: "queen" }) then await room.settled() -> waffles.views.length === 1 && elsewhere.views.length === 0 && lobby.views.length === 0

## The first view can carry more than the rest

A view goes out after every change, and a whole map is too big to send every time. `viewFor` is told when a view is a page's first, and that is the place for one. A page says where it is again every half minute, and when each of those was answered with a first view, a game that puts its whole world there sent it to every page twice a minute.

- only a page arriving gets a first view; the same page saying again where it is gets an ordinary one
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await waffles.say(room.as(waffles.player)) -> waffles.views.map(({ first }) => first).join() === "true,false"
- a page back on a new connection has arrived again
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures before then await before.close() then await room.play(before.player) captures back -> back.view.first === true

## A page speaks for a player only with that player's secret

Every page is told every player's id, so knowing one proves nothing. Joining gives the new player's page a secret, and that is what speaks for them from then on. Players saved before there were secrets have none and need none.

- a page that knows only a player's id is refused, is sent nothing of theirs, and can't act as them
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.lobby() captures imposter then await room.quiet() then await imposter.say({ type: "presence", gameId: room.game.id, playerId: waffles.player.id, secret: "a guess" }) then await imposter.act("take", { card: "queen" }) captures tried -> imposter.updates.join() === "refused" && imposter.views.length === 0 && tried.ok === false && room.game.state.turns === 0
- no page is told another player's secret
  - new _Companion({ Server: Subject }) captures room then await room.lobby() captures lobby then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await room.ask("/games") captures listed then await room.settled() then room.game.secrets.get(waffles.player.id) captures secret -> secret.length > 20 && !JSON.stringify([lobby.heard, pickle.heard, listed.body]).includes(secret)
- a player from before secrets speaks without one
  - new _Companion({ Server: Subject }) captures room then room.another({ saveState: { id: "old", players: [{ id: "p1", name: "Biscuit" }] } }) captures game then await room.play(game.players.get("p1")) captures page then await page.act("take", { card: "ace" }) captures done -> done.ok === true && page.view.mine[0] === "ace"

## An action runs as the page's own player

The server already knows whose page a message came from, so the player is never read from the message. A game's rules don't have to check who is really asking.

- an action claiming to be another player's is run as the page's own
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await waffles.act("take", { card: "queen", playerId: pickle.player.id }, { playerId: pickle.player.id }) -> room.game.state.hands[waffles.player.id].join() === "queen" && !room.game.state.hands[pickle.player.id]
- a page that is only watching can't act
  - new _Companion({ Server: Subject }) captures room then await room.watch() captures tv then await tv.act("shuffle") captures tried -> tried.ok === false && room.game.state.turns === 0
- a refusal is told, in the game's words, to the page that asked and no other; no view goes out for it
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await room.quiet() then await waffles.act("take", { card: "joker" }) captures tried then await room.settled() -> tried.error === "No jokers" && waffles.views.length === 0 && pickle.heard.length === 0
- a bug in an action is answered too, without saying what went wrong; that goes to the server's log
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await waffles.act("broken") captures tried -> tried.ok === false && tried.error === "Something went wrong"

## A broadcast reaches the game, and the lobby

`broadcast` is for a moment rather than for the state: a bang, a line for the log. It is the same for every page it reaches, so it is no place for a secret. The lobby hears them because its list of games follows who comes and goes.

- pages on the game, and pages that haven't said where they are, hear a broadcast; a page on another game doesn't
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle", room.another()) captures elsewhere then await room.lobby() captures lobby then await room.quiet() then room.game.broadcast("bang", {}) then await room.settled() -> waffles.updates.join() === "bang" && lobby.updates.join() === "bang" && elsewhere.heard.length === 0
- `gameId` always names the game; `id` does too unless the broadcast brings its own, as a player leaving does // games already read the player from `id`, so it stayed as it was and `gameId` went beside it
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await room.quiet() then room.game.broadcast("bang", {}) then room.game.removePlayer(pickle.player.id) then await room.settled() then room.game.id captures game -> waffles.heard.map(({ id, gameId }) => [id === game, gameId === game]).join() === "true,true,false,true" && waffles.heard[1].id === pickle.player.id
