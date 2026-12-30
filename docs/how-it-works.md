# How it works

## One table, several views

Everything that's going on in the game is in one object, the `Table` (`src/table/table.ts`): who's in the game, the maps, the fight, and what the players look at. It's plain data, and it's saved as it is.

Whatever shows something listens to the table, and draws itself again when it changes.

```mermaid
flowchart LR
  note[Session note] --> table
  map[Map tab] <--> table((Table))
  panel[Side panel] <--> table
  table --> view[playersView]
  view --> screen[Players' screen]
  view --> room[Room]
  room <--> page[Players' page<br>in their browser]
  page -- "may I move here?" --> room --> table
```

To change something, call `table.change()`. It remembers the step for undo, and tells everybody.

```ts
table.change(() => hurt(goblin, 7));
```

## Preparing and playing

A map remembers how the DM prepared it, so that a reset can go back there. `change()` looks at every map before and after a change, and `src/table/start.ts` decides what the change was:

- **The game,** while there's a fight on the map or while the players can see it, and for a while after that. The first change writes down how the map was, in `map.start`.
- **Preparation,** at any other time. If the map has a start by then, it changes along.

So a new tool doesn't have to think about it, as long as it uses `change()`.

## What the players may know

`playersView()` in `src/table/view.ts` is the only place that decides this. It leaves out hidden creatures, whatever is in the fog, and everybody's hit points. A monster has no name on their map, only in the turn order, and a face in a conversation has none at all. The players' screen and their page get what it returns, and nothing else.

The page needs more care, because a curious player can look inside it:

- The picture of the map is cut into pieces (`src/players/pieces.ts`). Squares that nobody has seen are left out on the DM's computer.
- Files have a random name there. The real names could give something away.
- Whatever a player asks for is checked in `src/players/room.ts`. The page is never trusted.

## The same map, three times

The map tab, the players' screen and the players' page all use `Board` (`src/tools/board.ts`). It draws the map, moves the view, and hands the pointer to the tool that's picked. A tool doesn't change anything itself. It tells its board, and every board does its own thing with that:

| | `moveTokens()` |
| --- | --- |
| Map tab | changes the table |
| Players' page | asks the DM's computer |
| Players' screen | nothing |

## The link

`src/players/server.ts` is a small web server inside Obsidian. It only listens to this computer, so `src/players/tunnel.ts` starts a program that lets others in. The end of the link, after the `#`, is a key. Browsers don't send that part to a server, so the page sends it as its first message, and without it the line is cut.

`src/players/messages.ts` lists every message that goes back and forth.

## Reading notes

`src/notes/markdown.ts` turns the text of a note into scenes, and `scenes.ts` finds the files they point to. Numbers and pictures of creatures come from `stats.ts`. None of them write to the vault. The only file DM Table ever adds is a map you paste or drop.
