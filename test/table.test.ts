import assert from "node:assert/strict";
import { test } from "node:test";
import { hurt, newCreature, readTyped, singulars, titled } from "../src/table/creatures";
import { begin, gather, join, leave, pass, reorder, upcoming } from "../src/table/fight";
import { addFace, MOST_FACES, removeFace } from "../src/table/faces";
import * as fog from "../src/table/fog";
import { rename } from "../src/table/rename";
import { hasChanged } from "../src/table/start";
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

/* Starting over */

const placeOf = (map: BattleMap, creature: Creature) => {
	const token = map.tokens.find((one) => one.creature === creature.id);
	return token && [token.x, token.y];
};

test("a reset puts a map back the way it was prepared", () => {
	const [asha, spy, wolf] = [newCreature("Asha", "party", { hp: 9 }), newCreature("Spy", "foe", { hp: 5, hidden: true }), newCreature("Wolf", "foe", { hp: 11 })];
	const { table, map } = newTable(asha, spy, wolf);
	table.change(() => table.move(map, { [asha.id]: { x: 2, y: 2 }, [spy.id]: { x: 9, y: 2 }, [wolf.id]: { x: 12, y: 8 } }));
	table.change(() => {
		map.fog.on = true;
		table.look(map);
		map.areas.push({ id: "trap", shape: "square", feet: 10, x: 15, y: 1, angle: 0, color: "red" });
	});
	assert.equal(map.start, undefined); // all of this was preparation
	const prepared = structuredClone(map);

	table.watched = () => true;
	table.change(() => table.move(map, { [asha.id]: { x: 14, y: 5 }, [spy.id]: { x: 13, y: 5 } }));
	table.change(() => {
		spy.hidden = undefined;
		hurt(asha, 4);
		asha.conditions.push("Prone");
		map.areas = [{ id: "fireball", shape: "circle", feet: 20, x: 9, y: 5, angle: 0, color: "red" }];
	});
	table.change((data) => (data.fight = gather([asha, spy, wolf], true, map.path)));
	table.change(() => table.forget([wolf.id]));
	const late = newCreature("Wolf", "foe", { hp: 11 });
	table.change(() => table.place(map, [late], { x: 5, y: 5 }));

	table.reset({ maps: true, fight: true });
	assert.deepEqual(map, prepared);
	assert.deepEqual([placeOf(map, asha), placeOf(map, spy), placeOf(map, wolf)], [[2, 2], [9, 2], [12, 8]]);
	assert.deepEqual([asha.hp, asha.conditions, spy.hidden, table.data.fight], [9, [], true, null]);
	assert.equal(table.creature(wolf.id)!.hp, 11);
	assert.equal(table.creature(late.id), undefined);

	table.undo();
	assert.deepEqual(placeOf(table.map!, asha), [14, 5]);
	assert.equal(table.creature(asha.id)!.hp, 5);
	assert.equal(table.data.fight!.turns.length, 2);
	table.redo();
	assert.deepEqual(placeOf(table.map!, asha), [2, 2]);
});

test("without a second screen, the game goes on after a fight", () => {
	const [asha, bat, ogre] = [newCreature("Asha", "party"), newCreature("Bat", "foe", { hp: 1 }), newCreature("Ogre", "foe")];
	const { table, map } = newTable(asha, bat);
	table.move(map, { [asha.id]: { x: 1, y: 1 }, [bat.id]: { x: 4, y: 1 } });
	table.change((data) => (data.fight = gather([asha, bat], true, map.path)));
	table.change((data) => (data.fight = null));
	assert.equal(hasChanged(map, table.data.creatures), false); // nobody has done anything yet
	table.change(() => table.forget([bat.id])); // the DM cleans up,
	table.change(() => table.move(map, { [asha.id]: { x: 15, y: 8 } })); // the party walks on,
	table.change(() => table.place(map, [ogre], { x: 10, y: 5 })); // and here's somebody for later
	const spot = placeOf(map, ogre);
	table.change(() => table.move(map, { [ogre.id]: { x: 12, y: 2 } }));
	assert.equal(hasChanged(map, table.data.creatures), true);
	table.reset({ maps: true, fight: true });
	assert.deepEqual([placeOf(map, asha), placeOf(map, bat), placeOf(map, ogre)], [[1, 1], [4, 1], spot]);
});

test("whatever the DM changes the next day is part of the next start", () => {
	const [asha, bram, wolf] = [newCreature("Asha", "party"), newCreature("Bram", "party"), newCreature("Wolf", "foe")];
	const { table, map } = newTable(asha, bram, wolf);
	table.move(map, { [asha.id]: { x: 1, y: 1 }, [bram.id]: { x: 1, y: 3 }, [wolf.id]: { x: 10, y: 5 } });
	map.fog.on = true;
	table.look(map);
	const paint = (x: number, value: typeof fog.OPENED | typeof fog.COVERED) => table.change(() => {
		const squares = table.squares(map);
		fog.paint(squares, 20, { x, y: 9, width: 1, height: 1 }, value);
		map.fog.squares = fog.write(squares);
	});
	table.watched = () => true;
	table.change(() => table.move(map, { [asha.id]: { x: 8, y: 1 }, [bram.id]: { x: 8, y: 3 }, [wolf.id]: { x: 12, y: 5 } }));
	paint(15, fog.OPENED);
	table.watched = () => false;
	map.start!.played -= 24 * 60 * 60 * 1000;

	const ogre = newCreature("Ogre", "foe", { size: 2 });
	table.change(() => table.place(map, [ogre], { x: 17, y: 5 }));
	table.change(() => table.move(map, { [bram.id]: { x: 5, y: 7 } }));
	table.change(() => table.forget([wolf.id]));
	paint(17, fog.COVERED);

	const spot = placeOf(map, ogre);
	table.watched = () => true;
	table.change(() => table.move(map, { [asha.id]: { x: 3, y: 9 }, [ogre.id]: { x: 1, y: 1 } }));
	table.reset({ maps: true, fight: true });
	assert.deepEqual([placeOf(map, asha), placeOf(map, bram), placeOf(map, ogre), placeOf(map, wolf)], [[1, 1], [5, 7], spot, undefined]);
	const squares = table.squares(map);
	assert.deepEqual([squares[9 * 20 + 15], squares[9 * 20 + 17], squares[20 + 8], squares[20 + 1]], [fog.DARK, fog.COVERED, fog.DARK, fog.SEEN]);
});

test("monsters that came with a fight go with it, and the rest can be left alone", () => {
	const asha = newCreature("Asha", "party", { hp: 9 });
	const { table, map } = newTable(asha);
	const bats = [newCreature("Bat", "foe", { hp: 1 }), newCreature("Bat", "foe", { hp: 1 })];
	const ambush = () => table.change((data) => {
		table.place(map, bats, { x: 12, y: 5 });
		data.fight = gather([asha, ...bats], true, map.path);
	});
	ambush();
	table.change(() => hurt(asha, 3));
	table.reset({ maps: true, fight: false });
	assert.deepEqual([map.tokens.length, asha.hp, table.data.fight?.turns.length], [1, 6, 2]);
	table.undo();
	table.reset({ maps: false, fight: true });
	assert.deepEqual([table.map!.tokens.length, table.creature(asha.id)!.hp, table.data.fight], [3, 9, null]);
});

test("a start moves along when the squares are lined up again", () => {
	const [asha, bram] = [newCreature("Asha", "party"), newCreature("Bram", "party")];
	const { table, map } = newTable(asha, bram);
	table.move(map, { [asha.id]: { x: 4, y: 2 }, [bram.id]: { x: 8, y: 2 } }); // 200, 100 and 400, 100 on the picture
	table.watched = () => true;
	table.change(() => table.regrid(map, { size: 25, x: 0, y: 0 }));
	assert.equal(map.start, undefined);
	table.change(() => table.move(map, { [asha.id]: { x: 20, y: 9 } }));
	table.change(() => table.regrid(map, { size: 100, x: 0, y: 0 }));
	table.reset({ maps: true, fight: true });
	assert.deepEqual([placeOf(map, asha), placeOf(map, bram)], [[2, 1], [4, 1]]);
});

test("the first face talks, and the last one brings back what the players saw", () => {
	const { table } = newTable();
	const { data } = table;
	const before = data.stage;
	data.stage = addFace(data.stage, { name: "The spy", path: "Secret spy.jpg" });
	data.stage = addFace(data.stage, { name: "Maud", path: "Maud.jpg" });
	data.stage = addFace(data.stage, { name: "Maud again", path: "Maud.jpg" });
	const view = playersView(table);
	assert.deepEqual(view.faces, [{ path: "Secret spy.jpg", speaks: true }, { path: "Maud.jpg", speaks: false }]);
	assert.ok(!JSON.stringify(view).includes("The spy"), "the players don't get a name");
	data.stage = removeFace(data.stage, "Secret spy.jpg");
	assert.deepEqual(playersView(table).faces, [{ path: "Maud.jpg", speaks: true }]);
	data.stage = removeFace(data.stage, "Maud.jpg");
	assert.deepEqual(data.stage, before);
	for (let i = 0; i < 9; i++) data.stage = addFace(data.stage, { name: "", path: `${i}.jpg` });
	assert.equal(playersView(table).faces?.length, MOST_FACES);
	data.dark = true;
	assert.equal(playersView(table).faces, undefined);
});

test("a folder with another name keeps its maps and pictures", () => {
	const { data } = newTable().table;
	const path = "Art/Cave.jpg";
	data.maps = { [path]: { ...newMap(), path } };
	data.stage = { show: "faces", faces: [{ name: "Maud", path: "Art/Maud.jpg" }], speaker: "Art/Maud.jpg", before: { show: "map", path } };
	assert.ok(rename(data, "Art", "Pictures"));
	assert.equal(data.maps["Pictures/Cave.jpg"]?.path, "Pictures/Cave.jpg");
	assert.deepEqual(data.stage, { show: "faces", faces: [{ name: "Maud", path: "Pictures/Maud.jpg" }], speaker: "Pictures/Maud.jpg", before: { show: "map", path: "Pictures/Cave.jpg" } });
	assert.ok(!rename(data, "Pict", "Else"), "part of a name isn't the folder");
});

test("after the practice, undo doesn't go back into it", () => {
	const goblin = newCreature("Goblin", "foe", { hp: 7 });
	const { table } = newTable(goblin);
	const before = structuredClone(table.data);
	table.change(() => hurt(table.creature(goblin.id)!, 7));
	table.rewind(before);
	assert.equal(table.creature(goblin.id)?.hp, 7);
	assert.ok(!table.canUndo);
});
