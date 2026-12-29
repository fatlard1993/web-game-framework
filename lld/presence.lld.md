# Who is here

> core/Server.js

**companion:** `lld/room.js`

Being in a game and being here are two things. A player is in the game from joining until they leave it, and their score and their place wait for them. They are here while a page of theirs is open on it. So a phone that reloads in the middle of a turn loses nothing, and a game can still tell that someone has gone home.

## Closing the page isn't leaving the game

`onPresence` is where a game decides what an empty chair means: take the ship out of space, skip the turn.

- a player whose page closed is still a player, and no longer here
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await waffles.close() then await room.moment() -> room.game.players.has(waffles.player.id) && !room.game.online.has(waffles.player.id)
- a reload isn't a departure: a player back within a moment was never said to have gone
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await room.play("Pickle") captures pickle then await room.quiet() then await waffles.close() then await room.play(waffles.player) then await room.moment() then await room.settled() -> room.game.online.has(waffles.player.id) && !pickle.updates.includes("presence")
- a player with two pages open is here until the last one closes
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures phone then await room.play(phone.player) captures laptop then await phone.close() then await room.moment() then room.game.online.has(phone.player.id) captures still then await laptop.close() then await room.moment() -> still === true && !room.game.online.has(phone.player.id)

## Going elsewhere is leaving, though the page stays open

A page only used to say which game it was on, never that it had left one, so a player who went back to the lobby counted as here until they closed the tab.

- a page that goes back to the lobby is as good as closed to its game
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then await waffles.say({ type: "presence", left: room.game.id }) then await room.moment() -> !room.game.online.has(waffles.player.id) && room.game.players.has(waffles.player.id)
- a page that goes to another game leaves the first
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures page then room.another() captures other then other.addPlayer("Waffles") captures again then other.setOnline(again.id, false) then await page.say(room.as(again, other)) then await room.moment() -> !room.game.online.has(page.player.id) && other.online.has(again.id)
- a goodbye to a game the page has already moved on from doesn't take it off the one it's on
  - new _Companion({ Server: Subject }) captures room then room.game captures first then await room.play("Waffles", room.another()) captures page then await page.say({ type: "presence", left: first.id }) then await room.moment() -> page.player.id && Object.values(room.server.games)[1].online.has(page.player.id)

## A page that watches is counted, not seated

A phone can turn into a remote while a TV is showing the game, which it can only do if it's told the TV is there. Games used to count their TVs by asking the server over and over.

- every page is told as a TV starts watching, and as it stops
  - new _Companion({ Server: Subject }) captures room then await room.play("Waffles") captures waffles then waffles.view.watchers captures before then await room.watch() captures tv then await room.settled() then waffles.view.watchers captures during then await tv.close() then await room.moment() then await room.settled() -> before === 0 && during === 1 && waffles.view.watchers === 0 && room.game.players.size === 1
- one page can watch several games, and is counted by each and sent them all // a TV of every table used to need a second socket, because a page's presence named one game
  - new _Companion({ Server: Subject }) captures room then room.game captures first then room.another() captures second then room.another() captures third then await room.watch(first, second) captures tv -> [first, second, third].map(({ watchers }) => watchers).join() === "1,1,0" && [...new Set(tv.views.map(({ gameId }) => gameId))].join() === [first.id, second.id].join()

## A computer player is always here

A bot has no page to close, so nothing would ever say it arrived. It is marked where it's made, and left out where a game asks about people.

- a bot is here without a page, and isn't one of the people here
  - new _Companion({ Server: Subject }) captures room then room.game.addPlayer("Gizmo", { bot: true }) captures bot then await room.play("Waffles") captures waffles then room.game.setOnline(bot.id, false) -> room.game.online.has(bot.id) && room.game.people().map(({ name }) => name).join() === "Waffles"
- after a restart the bots are here, and the people aren't until they come back
  - new _Companion({ Server: Subject, saves: {} }) captures room then await room.server.gamesLoaded then room.game.addPlayer("Gizmo", { bot: true }) captures bot then await room.play("Waffles") captures waffles then await room.restarted({ Server: Subject }) captures again -> again.game.players.size === 2 && again.game.online.has(bot.id) && !again.game.online.has(waffles.player.id)
