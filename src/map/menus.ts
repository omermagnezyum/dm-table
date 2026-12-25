/* What you get when you click the map with the right button. */
import { Menu, Notice } from "obsidian";
import { covers } from "../geometry/areas";
import type DmTable from "../main";
import { noteOf } from "../notes/stats";
import { fullName, newCreature } from "../table/creatures";
import type { Point, Side } from "../table/types";
import { askText, PictureChooser } from "../ui/ask";
import { conditionsMenu } from "../ui/creature-menus";
import { later } from "../ui/dom";
import type { DmBoard } from "./dm-board";

const SIZES: [string, number][] = [["Tiny", 0.5], ["Small or Medium", 1], ["Large (2 × 2)", 2], ["Huge (3 × 3)", 3], ["Gargantuan (4 × 4)", 4]];
const SIDES: [string, Side][] = [["Foe", "foe"], ["Friend or bystander", "other"]];

export function mapMenu(dm: DmTable, board: DmBoard, at: Point, ids: string[]): Menu {
	const menu = new Menu();
	if (ids.length) addCreatureItems(menu, dm, ids);
	else addGroundItems(menu, dm, board, at);
	return menu;
}

/** For the tokens that are picked. */
function addCreatureItems(menu: Menu, dm: DmTable, ids: string[]): void {
	const { table } = dm;
	const creatures = ids.flatMap((id) => table.creature(id) ?? []);
	const [first] = creatures;
	if (!first) return;
	const several = creatures.length > 1;
	const hidden = creatures.every((creature) => creature.hidden);
	menu.addItem((item) => item.setTitle(several ? `${creatures.length} tokens` : fullName(first)).setIsLabel(true));
	menu.addItem((item) =>
		item
			.setTitle(hidden ? "Show to the players" : "Hide from the players")
			.setIcon(hidden ? "eye" : "eye-off")
			.onClick(() => table.change(() => creatures.forEach((creature) => (creature.hidden = !hidden || undefined)))),
	);
	menu.addItem((item) =>
		item
			.setTitle("Conditions…")
			.setIcon("activity")
			.onClick((event) => nextTo(event, conditionsMenu(dm, ids))),
	);
	const note = several ? null : noteOf(dm.app, first.name);
	if (note) menu.addItem((item) => item.setTitle("Open their note").setIcon("file-text").onClick(() => later(dm.app.workspace.getLeaf("split").openFile(note))));

	menu.addSeparator();
	if (!several) {
		menu.addItem((item) =>
			item
				.setTitle("Rename…")
				.setIcon("pencil")
				.onClick(() => later(askText(dm.app, "What's their name?", first.name).then((name) => name && table.change(() => (first.name = name))))),
		);
	}
	menu.addItem((item) =>
		item
			.setTitle("Choose a picture…")
			.setIcon("image")
			.onClick(() => new PictureChooser(dm.app, (file) => table.change(() => creatures.forEach((creature) => (creature.picture = file.path)))).open()),
	);
	menu.addItem((item) =>
		item
			.setTitle("Size…")
			.setIcon("scaling")
			.onClick((event) => nextTo(event, pickOne(SIZES, creatures[0]!.size, (size) => table.change(() => creatures.forEach((creature) => (creature.size = size)))))),
	);
	if (creatures.every((creature) => creature.side !== "party")) {
		menu.addItem((item) =>
			item
				.setTitle("Friend or foe…")
				.setIcon("shield")
				.onClick((event) => nextTo(event, pickOne(SIDES, creatures[0]!.side, (side) => table.change(() => creatures.forEach((creature) => (creature.side = side)))))),
		);
	}
	menu.addSeparator();
	menu.addItem((item) => item.setTitle("Take off the map").setIcon("trash-2").setWarning(true).onClick(() => takeOff(dm, ids)));
}

/** A menu of values, with a tick for the one they have. */
function pickOne<T>(options: [string, T][], current: T, pick: (value: T) => void): Menu {
	const menu = new Menu();
	for (const [title, value] of options) menu.addItem((item) => item.setTitle(title).setChecked(value === current).onClick(() => pick(value)));
	return menu;
}

/** Opens a second menu where the first one was clicked. */
function nextTo(event: MouseEvent | KeyboardEvent, menu: Menu): void {
	if ("clientX" in event) menu.showAtMouseEvent(event);
	else {
		const { left, bottom } = (event.targetNode as HTMLElement).getBoundingClientRect();
		menu.showAtPosition({ x: left, y: bottom });
	}
}

/** For an empty square. */
function addGroundItems(menu: Menu, dm: DmTable, board: DmBoard, at: Point): void {
	const { table } = dm;
	const { map } = table;
	if (!map) return;
	const area = [...map.areas].reverse().find((one) => covers(board.lay(one), at, table.feetPerSquare()));
	if (area) {
		menu.addItem((item) =>
			item
				.setTitle("Remove this area")
				.setIcon("trash-2")
				.onClick(() => table.change(() => (map.areas = map.areas.filter((one) => one.id !== area.id)))),
		);
	}
	menu.addItem((item) => item.setTitle("Point here").setIcon("locate").onClick(() => board.point(at)));
	menu.addItem((item) =>
		item
			.setTitle("Put a token here…")
			.setIcon("user-plus")
			.onClick(() => later(askText(dm.app, "Who's there?", "Old Maud").then((name) => name && table.change(() => table.place(map, [newCreature(name, "other")], at))))),
	);
	menu.addSeparator();
	menu.addItem((item) =>
		item
			.setTitle("Players see only this part")
			.setIcon("crop")
			.onClick(() => {
				const { x, y, width, height } = board.camera.box;
				table.set(() => (map.frame = { x: Math.round(x), y: Math.round(y), width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }));
				new Notice("The players' screen now shows the part of the map that you see.");
			}),
	);
	if (map.frame) menu.addItem((item) => item.setTitle("Players see the whole map").setIcon("maximize").onClick(() => table.set(() => delete map.frame)));
}

/** Characters stay in the party. Everybody else is gone. */
export function takeOff(dm: DmTable, ids: string[]): void {
	const { table } = dm;
	table.change(() => {
		const { map } = table;
		if (map) map.tokens = map.tokens.filter((token) => !ids.includes(token.creature));
		table.forget(ids.filter((id) => table.creature(id)?.side !== "party"));
	});
}
