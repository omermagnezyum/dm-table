import assert from "node:assert/strict";
import { test } from "node:test";
import { hurt, newCreature, readTyped, singulars, titled } from "../src/table/creatures";
import { begin, gather, join, leave, pass, reorder, upcoming } from "../src/table/fight";
import * as fog from "../src/table/fog";
import { Table } from "../src/table/table";
import { emptyTable, type BattleMap, type Creature } from "../src/table/types";
import { playersView } from "../src/table/view";

const newMap = (columns = 20, rows = 10): BattleMap => ({
	path: "Cave.jpg",
	width: columns * 50,
	height: rows * 50,
	grid: { size: 50, x: 0, y: 0 },
	showGrid: true,
	tokens: [],
	areas: [],
	fog: { on: false, sight: 20, squares: "" },
});

function newTable(...creatures: Creature[]): { table: Table; map: BattleMap } {
	const table = new Table(emptyTable(), () => 5);
	const map = (table.data.maps["Cave.jpg"] = newMap());
	table.open = map.path;
	table.data.stage = { show: "map", path: map.path };
	table.place(map, creatures, { x: 5, y: 5 });
	return { table, map };
}

test("what a DM types", () => {
	assert.deepEqual(readTyped("3 goblins 7hp, ogre and 2x wolf"), [
		{ name: "goblins", count: 3, hp: 7 },
		{ name: "ogre", count: 1 },
		{ name: "wolf", count: 2 },
	]);
	assert.deepEqual(readTyped("Hobgoblin captain hp 39 ac 17"), [{ name: "Hobgoblin captain", count: 1, hp: 39, ac: 17 }]);
	assert.deepEqual(readTyped("bandit x4"), [{ name: "bandit", count: 4 }]);
	assert.ok(singulars("wolves").includes("wolf") && singulars("harpies").includes("harpy") && singulars("goblins").includes("goblin"));
	assert.deepEqual(singulars("Boss"), ["Boss"]);
	assert.equal(titled("goblin boss"), "Goblin Boss");
	assert.equal(titled("Ser Bryn of the Fen"), "Ser Bryn of the Fen");
});

test("namesakes get a number each, and everybody a square", () => {
	const { table, map } = newTable(newCreature("Goblin", "foe"), newCreature("Goblin", "foe"), newCreature("Ogre", "foe", { size: 2 }));
	const goblins = Object.values(table.data.creatures).filter((one) => one.name === "Goblin");
	assert.deepEqual(goblins.map((one) => one.number), [1, 2]);
	assert.equal(Object.values(table.data.creatures).find((one) => one.name === "Ogre")!.number, undefined);
	table.place(map, [newCreature("Goblin", "foe")], { x: 5, y: 5 });
	assert.deepEqual(Object.values(table.data.creatures).filter((one) => one.name === "Goblin").map((one) => one.number), [1, 2, 3]);
	const squares = map.tokens.map((token) => `${token.x},${token.y}`);
	assert.equal(new Set(squares).size, squares.length);
});

test("damage stops at 0 and healing at the most", () => {
	const ogre = newCreature("Ogre", "foe", { hp: 59 });
	hurt(ogre, 70);
	assert.equal(ogre.hp, 0);
	hurt(ogre, -100);
	assert.equal(ogre.hp, 59);
});

test("the turn order: sorted, skips the fallen, and counts rounds", () => {
	const [asha, bram, wolf, bat] = [newCreature("Asha", "party"), newCreature("Bram", "party"), newCreature("Wolf", "foe", { hp: 11 }), newCreature("Bat", "foe", { hp: 1 })];
	const all = Object.fromEntries([asha, bram, wolf, bat].map((one) => [one.id, one]));
	const fight = gather([asha, bram, wolf, bat], true);
	assert.deepEqual(fight.turns.map((turn) => turn.initiative === null), [true, true, false, false]);
	[12, 18, 15, 3].forEach((number, i) => (fight.turns[i]!.initiative = number));
	begin(fight, all);
	const names = () => upcoming(fight, all, 9).map((turn) => all[turn.creatures[0]!]!.name);
	assert.deepEqual(names(), ["Bram", "Wolf", "Asha", "Bat"]);
	wolf.hp = 0;
	pass(fight, all);
	assert.deepEqual(names(), ["Asha", "Bat", "Bram"]);
	pass(fight, all);
	pass(fight, all);
	assert.equal(fight.round, 2);
	assert.equal(names()[0], "Bram");
	pass(fight, all, -1);
	assert.equal(fight.round, 1);
	assert.equal(names()[0], "Bat");
});

test("a turn can be put anywhere, and its number follows", () => {
	const party = ["A", "B", "C", "D"].map((name) => newCreature(name, "party"));
	const all = Object.fromEntries(party.map((one) => [one.id, one]));
	const fight = gather(party, true);
	[20, 15, 10, 5].forEach((number, i) => (fight.turns[i]!.initiative = number));
	begin(fight, all);
	const names = () => fight.turns.map((turn) => all[turn.creatures[0]!]!.name + turn.initiative).join(" ");
	reorder(fight, 3, 0);
	assert.equal(names(), "D20 A20 B15 C10");
	assert.equal(all[fight.turns.find((turn) => turn.id === fight.now)!.creatures[0]!]!.name, "A");
	reorder(fight, 1, 3); // A was up, and goes to the end: B is up now
	assert.equal(names(), "D20 B15 C10 A10");
	assert.equal(all[fight.turns.find((turn) => turn.id === fight.now)!.creatures[0]!]!.name, "B");
});

test("monsters with the same name share a turn, late ones join in", () => {
	const wolves = [1, 2, 3].map(() => newCreature("Wolf", "foe"));
	const fight = gather(wolves, true);
	assert.equal(fight.turns.length, 1);
	assert.equal(gather(wolves, false).turns.length, 3);
	const all = Object.fromEntries(wolves.map((one) => [one.id, one]));
	begin(fight, all);
	const ogre = newCreature("Ogre", "foe", { initiative: 50 });
	all[ogre.id] = ogre;
	join(fight, [...wolves, ogre], true);
	assert.deepEqual(fight.turns.map((turn) => turn.creatures.length), [1, 3]);
	leave(fight, wolves.map((one) => one.id));
	assert.equal(fight.turns.length, 1);
	assert.equal(fight.now, fight.turns[0]!.id);
});

test("the fog opens around the party, and hands beat eyes", () => {
	const squares = new Uint8Array(100);
	fog.look(squares, 10, { x: 5, y: 5 }, 1, 2);
	assert.equal(squares[55], fog.SEEN);
	assert.equal(squares[57], fog.SEEN);
	assert.equal(squares[58], fog.DARK);
	fog.paint(squares, 10, { x: 5, y: 5, width: 2, height: 1 }, fog.COVERED);
	fog.look(squares, 10, { x: 5, y: 5 }, 1, 2);
	assert.equal(squares[55], fog.COVERED);
	assert.deepEqual(fog.read(fog.write(squares), 100), squares);
	assert.equal(fog.write(new Uint8Array(120)), "0*120");
});

test("players get nothing about who's hidden, in the dark, or how hurt a monster is", () => {
	const asha = newCreature("Asha", "party", { hp: 9 });
	const spy = newCreature("Spy", "foe", { hidden: true });
	const wolf = newCreature("Wolf", "foe", { hp: 11 });
	const { table, map } = newTable(asha, spy, wolf);
	map.tokens.find((token) => token.creature === wolf.id)!.x = 18;
	const seen = () => playersView(table).map!.tokens.map((token) => token.id);
	assert.deepEqual(seen(), [asha.id, wolf.id]);
	map.fog.on = true;
	table.look(map);
	assert.deepEqual(seen(), [asha.id]);
	const text = JSON.stringify(playersView(table));
	assert.ok(!/Spy|Wolf|health/.test(text), text);

	table.data.fight = gather([asha, spy, wolf], true);
	[5, 20, 15].forEach((number, i) => (table.data.fight!.turns[i]!.initiative = number));
	begin(table.data.fight, table.data.creatures);
	assert.deepEqual(playersView(table).fight!.turns.map((turn) => turn.name), ["Asha"]);
	table.data.dark = true;
	assert.equal(playersView(table).show, "nothing");
});

test("a step can be taken back, and what the players see stays", () => {
	const asha = newCreature("Asha", "party");
	const { table, map } = newTable(asha);
	const [before] = structuredClone(map.tokens);
	table.change(() => table.move(map, { [asha.id]: { x: 9, y: 2 } }));
	table.set((data) => (data.dark = true));
	assert.deepEqual([table.map?.tokens[0]?.x, table.map?.tokens[0]?.y], [9, 2]);
	table.undo();
	assert.deepEqual(table.map!.tokens[0], before);
	assert.equal(table.data.dark, true);
	table.redo();
	assert.equal(table.map!.tokens[0]!.x, 9);
});

test("a corrected grid leaves everybody where they were on the picture", () => {
	const asha = newCreature("Asha", "party");
	const { table, map } = newTable(asha);
	table.move(map, { [asha.id]: { x: 10, y: 6 } }); // 500, 300 on the picture
	table.regrid(map, { size: 100, x: 0, y: 0 });
	assert.deepEqual({ x: map.tokens[0]!.x, y: map.tokens[0]!.y }, { x: 5, y: 3 });
});
