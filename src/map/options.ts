/* The row under the tools: what you can set for the tool that's picked. */
import { SHAPES } from "../geometry/areas";
import { squaresOn } from "../geometry/grid";
import type DmTable from "../main";
import { recruit } from "../notes/recruit";
import { readTyped, type Typed } from "../table/creatures";
import * as fog from "../table/fog";
import type { AreaShape, BattleMap } from "../table/types";
import type { AreaTool } from "../tools/tools";
import { choice, later, numberField, textButton } from "../ui/dom";
import { PartyEditor } from "../ui/party-editor";
import type { DmBoard } from "./dm-board";
import { findGrid } from "./new-map";

/** Adds the party, or monsters by name. */
export function addOptions(row: HTMLElement, dm: DmTable, board: DmBoard, map: BattleMap): void {
	const { table } = dm;
	const middle = () => {
		const { x, y, width, height } = board.camera.box;
		return { x: x + width / 2, y: y + height / 2 };
	};
	const missing = table.party.filter((character) => !map.tokens.some((token) => token.creature === character.id));
	if (!table.party.length) textButton(row, "Who's in the party?", () => new PartyEditor(dm, () => placeParty()).open(), { icon: "users", main: true });
	else if (missing.length) textButton(row, `Add the party (${missing.length})`, () => placeParty(), { icon: "users", main: true });
	else textButton(row, "Party", () => new PartyEditor(dm).open(), { icon: "users", tip: "Change who's in the party" });

	const placeParty = () => table.change(() => table.place(map, table.party, middle()));

	const field = row.createEl("input", { type: "text", cls: "dm-table-add", placeholder: "Monsters: 3 goblins, ogre 59hp", attr: { "aria-label": "Which monsters, and how many" } });
	const add = async (typed: Typed[]) => {
		if (!typed.length) return;
		const creatures = await recruit(dm, typed, "foe");
		dm.addedNow(creatures);
		table.change(() => table.place(map, creatures, middle()));
		board.selection.clear();
		for (const creature of creatures) board.selection.add(creature.id);
		board.selected();
		board.redraw();
	};
	const addTyped = () => {
		const typed = readTyped(field.value);
		field.value = "";
		later(add(typed));
	};
	field.addEventListener("keydown", (event) => event.key === "Enter" && addTyped());
	textButton(row, "Add", addTyped);
	for (const typed of dm.added) textButton(row, typed.name, () => later(add([typed])), { icon: "plus", tip: "One more of these" });
}

export function areaOptions(row: HTMLElement, dm: DmTable, tool: AreaTool, redraw: () => void): void {
	const shapes = (Object.keys(SHAPES) as AreaShape[]).map((value) => ({ value, label: SHAPES[value].name, icon: SHAPES[value].icon }));
	choice(row, shapes, tool.shape, (shape) => {
		tool.shape = shape;
		redraw();
	});
	const step = dm.settings.feetPerSquare;
	const label = { circle: "Radius", cone: "Length", line: "Length", square: "Side" }[tool.shape];
	numberField(row, { label, unit: "ft", value: tool.feet[tool.shape], min: step, max: step * 60, step, onChange: (feet) => (tool.feet[tool.shape] = feet) });
	hint(row, tool.shape === "circle" || tool.shape === "square" ? "Press where it goes. Drag to change its size." : "Press where it starts, and drag to aim.");
	const { map } = dm.table;
	if (map?.areas.length) textButton(row, "Remove all", () => dm.table.change(() => (map.areas = [])));
}

export type Brush = typeof fog.OPENED | typeof fog.COVERED;

export function fogOptions(row: HTMLElement, dm: DmTable, map: BattleMap, brush: Brush, pick: (brush: Brush) => void): void {
	const { table } = dm;
	const all = (value: Brush | typeof fog.DARK) => table.change(() => {
		const { columns, rows } = squaresOn(map);
		map.fog.squares = value === fog.DARK ? "" : fog.write(new Uint8Array(columns * rows).fill(value));
		table.look(map);
	});
	if (!map.fog.on) {
		textButton(row, "Turn on the fog", () => table.change(() => {
			map.fog.on = true;
			table.look(map);
		}), { icon: "cloud-fog", main: true });
		return hint(row, "The map goes dark, and opens up as the party walks around.");
	}
	choice(row, [{ value: String(fog.OPENED), label: "Open" }, { value: String(fog.COVERED), label: "Cover" }], String(brush), (value) => pick(Number(value) as Brush));
	hint(row, "Drag a box over the map.");
	numberField(row, {
		label: "The party sees",
		unit: "ft",
		value: map.fog.sight,
		min: 0,
		max: 1000,
		step: dm.settings.feetPerSquare,
		onChange: (sight) => table.change(() => {
			map.fog.sight = sight;
			table.look(map);
		}),
	});
	textButton(row, "Start over", () => all(fog.DARK), { tip: "Cover the map again, except where the party is" });
	textButton(row, "Turn it off", () => table.change(() => (map.fog.on = false)));
}

export function gridOptions(row: HTMLElement, dm: DmTable, map: BattleMap): void {
	const { table } = dm;
	const { columns } = squaresOn(map);
	hint(row, "Drag a box over 3 × 3 squares of the map, or:");
	numberField(row, {
		label: "Squares across",
		value: columns,
		min: 2,
		max: 300,
		onChange: (across) => table.change(() => table.regrid(map, { size: map.width / across, x: 0, y: 0 })),
	});
	textButton(row, "Find them", () => later(find()), { icon: "wand-2", tip: "Look for grid lines on the picture" });
	textButton(row, map.showGrid ? "Hide our lines" : "Draw lines", () => table.set(() => (map.showGrid = !map.showGrid)));

	const find = async () => {
		const file = dm.app.vault.getFileByPath(map.path);
		const grid = file && findGrid(await dm.pictures.full(file));
		if (grid) table.change(() => table.regrid(map, grid));
		else row.createSpan({ cls: "dm-table-hint", text: "I see no lines on this map." });
	};
}

function hint(row: HTMLElement, text: string): void {
	row.createSpan({ cls: "dm-table-hint", text });
}

