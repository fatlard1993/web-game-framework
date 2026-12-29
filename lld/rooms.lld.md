# Rooms

> core/router/basicGameRoutes.js

**companion:** `lld/room.js`

A room is a game anyone who can reach the server may make, join, leave and delete. There are no accounts: someone scans a code and is playing. So these routes trust nothing they're sent.

`routes` below is the described `basicGameRoutes`, on a real server.

## A game is made from its options, and nothing else

A server makes games from more than options: from a save, when it starts. What a page sends to make one is only ever the first.

- a save sent with a create is dropped, so nobody can hand the server a game already won, or one with another's id
  - new _Companion({ routes: Subject }) captures room then await room.server.ready then await room.ask("/games", { method: "POST", body: { name: "Tuesday", saveState: { id: "mine", state: { turns: 99 } } } }) captures made then room.server.games[made.body.id] captures game -> made.status === 201 && made.body.id !== "mine" && game.state.turns === 0 && game.name === "Tuesday"
- a game that turns its options down answers with its reason, as the asker's mistake and not the server's
  - new _Companion({ routes: Subject }) captures room then await room.ask("/games", { method: "POST", body: { name: "Tuesday", decks: 0 } }) captures refused -> refused.status === 400 && refused.body.message === "Pick at least one deck" && Object.keys(room.server.games).length === 0

## A seat is taken back, or given up, only with its secret

- joining as a player who is already there needs their secret: an id alone, which every page has, is refused
  - new _Companion({ routes: Subject }) captures room then room.game.addPlayer("Waffles") captures waffles then `/games/${room.game.id}/join` captures join then await room.ask(join, { method: "POST", body: { playerId: waffles.id, secret: "a guess" } }) captures guessed then await room.ask(join, { method: "POST", body: { playerId: waffles.id, secret: room.game.secrets.get(waffles.id) } }) captures known -> guessed.status === 403 && !guessed.body.secret && known.status === 200 && known.body.id === waffles.id && room.game.players.size === 1
- one player can't take another out of the game
  - new _Companion({ routes: Subject }) captures room then room.game.addPlayer("Waffles") captures waffles then `/games/${room.game.id}/${waffles.id}/exit` captures exit then await room.ask(exit, { method: "POST" }) captures tried then room.game.players.size captures kept then await room.ask(exit, { method: "POST", headers: { "x-player-secret": room.game.secrets.get(waffles.id) } }) captures left -> tried.status === 403 && kept === 1 && left.status === 200 && room.game.players.size === 0

## A private game is unlisted, not locked

A game's id is already the code: anyone with the link can join any game. So private takes a game off the list and adds nothing to its door. A page that was given the link, or has a seat, asks for it by name.

- a private game is listed only to a page that names it, and its link opens it like any other
  - new _Companion({ routes: Subject }) captures room then room.another({ name: "Everyone" }) then room.another({ name: "Secret", private: true }) captures hidden then await room.ask("/games") captures listed then await room.ask(`/games?include=${hidden.id}`) captures named then await room.ask(`/games/${hidden.id}`) captures opened -> listed.body.map(({ name }) => name).join() === "Everyone" && named.body.map(({ name }) => name).join() === "Everyone,Secret" && opened.status === 200

## What a stranger can ask

**module:** `core/Server.js`

`/.well-known/web-game` answers whoever watches over the games on a machine, and so answers anyone.

- players are counted there and never named, and a private game is counted and not named
  - new _Companion() captures room then await room.play("Waffles") then room.another({ name: "Secret", private: true }) then await room.ask("/.well-known/web-game") captures status -> status.body.games === 2 && status.body.players === 1 && status.body.rooms.length === 1 && !/Waffles|Secret/.test(JSON.stringify(status.body))

## Deleting

- anyone may delete any game; `deleteOnlyEmpty` keeps one that someone is in, though not for the sake of its bots
  - new _Companion({ routes: Subject, deleteOnlyEmpty: true }) captures room then room.game.id captures id then room.game.addPlayer("Gizmo", { bot: true }) then await room.play("Waffles") captures waffles then await room.ask(`/games/${id}`, { method: "DELETE" }) captures busy then await waffles.close() then await room.moment() then await room.ask(`/games/${id}`, { method: "DELETE" }) captures empty -> busy.status === 409 && empty.status === 204 && !room.server.games[id]
  - new _Companion({ routes: Subject }) captures room then await room.play("Waffles") captures waffles then room.game.id captures id then await room.ask(`/games/${id}`, { method: "DELETE" }) captures gone -> gone.status === 204 && !room.server.games[id]
