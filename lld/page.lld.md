# A page on a game

> client/enterGame.js

**companion:** `lld/room.js`

`enterGame` is how every play screen starts. Entering once keeps the page on the game, through whatever happens to the network, until the page leaves or the game is gone. A game writes nothing of its own for a lost connection.

The claims run the client's own modules against a real server, with a network that can be cut.

## A lost connection heals by itself

- back on the network, the page is itself again: it says where it is, and is sent the game as it is now
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then new Array() captures drawn then await Subject(room.game.id, { onState: view => drawn.push(view) }) captures entered then await room.until(() => drawn.length) then room.offline() then room.game.act(waffles.id, "take", { card: "queen" }) then await Bun.sleep(20) then drawn.length captures before then await room.online() then await room.until(() => drawn.length > before) then drawn[before] captures view then entered.leave() -> view.mine.join() === "queen" && view.first === true

## Only the server can say a game is gone

A game that's gone costs this browser its seat, and the seat is the only way back to its player. A server that couldn't be reached used to count as the game being gone.

- a server that can't be reached is a failure, with a reason, and the seat is kept
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then new Array() captures told then room.offline() then await Subject(room.game.id, { gone: () => told.push("gone"), failed: reason => told.push(`failed: ${reason}`) }) -> told.join() === "failed: Failed to fetch" && localStorage.getItem(`wgf.seat.${room.game.id}`) === waffles.id
- a game the server doesn't know is gone, and its seat and secret are forgotten
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then room.game.id captures id then new Array() captures told then room.server.removeGame(id) then await Subject(id, { gone: () => told.push("gone"), failed: () => told.push("failed") }) -> told.join() === "gone" && !localStorage.getItem(`wgf.seat.${id}`) && !localStorage.getItem(`wgf.secret.${waffles.id}`)
- so is one deleted while the page is open on it
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then room.game.id captures id then new Array() captures told then await Subject(id, { gone: () => told.push("gone") }) captures entered then room.server.removeGame(id) then await room.until(() => told.length) then entered.leave() -> told.join() === "gone" && !localStorage.getItem(`wgf.seat.${id}`)

## A page is on a game only while its screen is up

The game takes a moment to arrive, and someone can press back before it does.

- a screen taken down before its game arrived never starts following it
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then room.game.setOnline(waffles.id, false) then new Array() captures drawn then await Subject(room.game.id, { owner: { elem: document.createElement("div") }, onState: view => drawn.push(view) }) then await room.moment() -> drawn.length === 0 && !room.game.online.has(waffles.id)
- leaving tells the server, so the player isn't here while they read the lobby
  - new _Companion() captures room then await room.sit("Waffles") captures waffles then await Subject(room.game.id, {}) captures entered then await room.moment() then room.game.online.has(waffles.id) captures playing then entered.leave() then await room.moment() -> playing === true && !room.game.online.has(waffles.id)
- a browser with no seat in the game isn't put in one: the screen is told, and decides
  - new _Companion() captures room then await room.online() then new Array() captures told then await Subject(room.game.id, { notMember: game => told.push(game.id), onState: () => told.push("a view") }) then await room.moment() -> told.join() === room.game.id

## A TV finds its own game

**module:** `client/watching.js`

A game used to pick what its TV showed, and move it on when that ended, by itself. `followGame` is given how to choose, and does both.

- the TV moves to a better game when one starts, and back when that one ends
  - new _Companion() captures room then await room.online() then room.another({ name: "Warm-up" }) then new Array() captures shown then Subject.followGame(games => games.find(({ name }) => name === "Final") ?? games[0], { onSwitch: game => shown.push(game?.name ?? "nothing") }) captures stop then await room.until(() => shown.length === 1) then await room.ask("/games", { method: "POST", body: { name: "Final" } }) captures final then await room.until(() => shown.length === 2) then room.server.removeGame(final.body.id) then await room.until(() => shown.length === 3) then stop() -> shown.join() === "Warm-up,Final,Warm-up"
- with nothing left to show, it says so rather than keeping the last game up
  - new _Companion() captures room then await room.online() then room.another({ name: "Warm-up" }) captures only then new Array() captures shown then Subject.followGame(games => games[0], { onSwitch: game => shown.push(game?.name ?? "nothing") }) captures stop then await room.until(() => shown.length === 1) then room.server.removeGame(only.id) then await room.until(() => shown.length === 2) then stop() -> shown.join() === "Warm-up,nothing"
