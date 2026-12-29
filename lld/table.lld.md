# An open table

> client/table.js

**companion:** `lld/room.js`

Not everything is a game with seats. A scoreboard on the wall is one thing that anyone who opens the page can change. A table's state changes only by ops, and one function, `apply(state, op)`, says what an op does, on the server and on the page. That is what lets a page show its own change before the server has heard of it, and still end up agreeing with everyone else.

The table here keeps score: an op gives someone points, and more than ten at once is refused.

## Anyone may change it

**module:** `core/table.js`

- a page with no seat changes a table, though in an ordinary game it could only watch
  - new _Companion({ table: Subject.createTable }) captures room then await room.server.gamesLoaded then await room.watch() captures page then await page.act("ops", { ops: [{ who: "Waffles", by: 2 }] }) captures done then await room.settled() -> done.ok === true && page.view.state.Waffles === 2
- a change of several ops is all of them or none
  - new _Companion({ table: Subject.createTable }) captures room then await room.server.gamesLoaded then await room.watch() captures page then await page.act("ops", { ops: [{ who: "Waffles", by: 2 }, { who: "Pickle", by: 99 }] }) captures tried -> tried.error === "Too many points at once" && Object.keys(room.game.state).length === 0

## There is one, and it's always there

**module:** `core/table.js`

- the server makes the table when none was saved, and after a restart it's the same one
  - new _Companion({ table: Subject.createTable, saves: {} }) captures room then await room.server.gamesLoaded then room.game.act(null, "ops", { ops: [{ who: "Waffles", by: 2 }] }) then await room.restarted({ table: Subject.createTable }) captures again then await again.ask("/table") captures found -> found.body.id === room.game.id && again.game.state.Waffles === 2 && Object.keys(again.server.games).length === 1

## A page shows its change before the server has it

- a change is drawn at once, and the server ends up with it
  - new _Companion({ table: true }) captures room then await room.online() then new Array() captures drawn then await Subject.openTable({ apply: _Companion.score, onState: state => drawn.push(state.Waffles) }) captures table then table.change({ who: "Waffles", by: 2 }) then drawn.at(-1) captures atOnce then await room.until(() => !table.pending) then table.leave() -> atOnce === 2 && room.game.state.Waffles === 2
- a change is never drawn twice, though the server's new state, with it in, arrives before the answer that says it was taken
  - new _Companion({ table: true }) captures room then await room.online() then new Array() captures drawn then await Subject.openTable({ apply: _Companion.score, onState: state => drawn.push(state.Waffles ?? 0) }) captures table then await room.until(() => drawn.length) then table.change({ who: "Waffles", by: 1 }) then table.change({ who: "Waffles", by: 1 }) then await room.until(() => !table.pending) then await room.moment() then table.leave() -> Math.max(...drawn) === 2 && drawn.at(-1) === 2
- what others change is drawn too, beside this page's own
  - new _Companion({ table: true }) captures room then await room.online() then new Array() captures drawn then await Subject.openTable({ apply: _Companion.score, onState: state => drawn.push(state) }) captures table then table.change({ who: "Waffles", by: 1 }) then room.game.act(null, "ops", { ops: [{ who: "Pickle", by: 3 }] }) then await room.until(() => drawn.at(-1)?.Pickle && !table.pending) then table.leave() -> drawn.at(-1).Waffles === 1 && drawn.at(-1).Pickle === 3
- a change the table turns down is never drawn, and doesn't stop the ones after it
  - new _Companion({ table: true }) captures room then await room.online() then new Array() captures drawn then await Subject.openTable({ apply: _Companion.score, onState: state => drawn.push(state.Waffles) }) captures table then table.change({ who: "Waffles", by: 99 }) then table.change({ who: "Waffles", by: 1 }) then await room.until(() => !table.pending) then table.leave() -> Math.max(...drawn.filter(Boolean)) === 1 && table.state.Waffles === 1

## A change made offline isn't lost

- it is kept in the browser, through a reload, and sent when there's a table to send it to
  - new _Companion({ table: true }) captures room then await room.online() then await Subject.openTable({ apply: _Companion.score }) captures before then room.offline() then before.change({ who: "Waffles", by: 2 }) then before.leave() then Object.keys(room.game.state).length captures reached then await room.online() then await Subject.openTable({ apply: _Companion.score }) captures after then await room.until(() => !after.pending) then after.leave() -> reached === 0 && room.game.state.Waffles === 2

## A change is made once, however often it's sent

A page that hears no answer can't tell whether the table took its change, so it sends it again. Each change carries an id of its own, and the table keeps the ids of the last thousand it took, saved in the same record as the state they changed.

- a change the table took, whose answer was lost, isn't made again when the page sends it again
  - new _Companion({ table: true }) captures room then await room.online() then await Subject.openTable({ apply: _Companion.score }) captures table then room.losesTheNextAnswer() then table.change({ who: "Waffles", by: 1 }) then await room.until(() => room.game.state.Waffles) then table.pending captures unanswered then await room.online() then await room.until(() => !table.pending) then table.leave() -> unanswered === 1 && room.game.state.Waffles === 1
- nor when the server was restarted in between
  - new _Companion({ table: true, saves: {} }) captures room then await room.server.gamesLoaded then { id: "c1", ops: [{ who: "Waffles", by: 1 }] } captures change then room.game.act(null, "ops", change) then await room.restarted({ table: true }) captures again then again.game.act(null, "ops", change) captures done -> done.ok === true && again.game.state.Waffles === 1
- a change the table turned down isn't remembered as taken
  - new _Companion({ table: true }) captures room then await room.server.gamesLoaded then room.game.act(null, "ops", { id: "c1", ops: [{ who: "Waffles", by: 99 }] }) then room.game.act(null, "ops", { id: "c1", ops: [{ who: "Waffles", by: 1 }] }) -> room.game.state.Waffles === 1
- two pages of one browser, each sending what it left unsent, make it once
  - new _Companion({ table: true }) captures room then await room.online() then await Subject.openTable({ apply: _Companion.score }) captures before then room.offline() then before.change({ who: "Waffles", by: 2 }) then before.leave() then await room.online() then await Promise.all([Subject.openTable({ apply: _Companion.score }), Subject.openTable({ apply: _Companion.score })]) captures tabs then await room.until(() => tabs.every(tab => !tab.pending)) then tabs.forEach(tab => tab.leave()) -> room.game.state.Waffles === 2
- a change kept by a browser from before changes had ids of their own is given one // they were numbered from 1 in every browser, so two browsers' first changes would pass for one
  - new _Companion({ table: true }) captures room then await room.online() then room.game.act(null, "ops", { id: "1", ops: [{ who: "Pickle", by: 1 }] }) then localStorage.setItem("wgf.table.pending", JSON.stringify([{ id: 1, op: { who: "Waffles", by: 2 } }])) then await Subject.openTable({ apply: _Companion.score }) captures table then await room.until(() => !table.pending) then table.leave() -> room.game.state.Waffles === 2
