/* Menus and fields for creatures. The map and the turn order use the same ones. */
import { Menu } from "obsidian";
import type DmTable from "../main";
import { CONDITIONS, hurt, toggleCondition } from "../table/creatures";
import type { Creature } from "../table/types";
import { askText } from "./ask";
import { iconButton, later } from "./dom";

/** A list of conditions with a tick for the ones they have. */
export function conditionsMenu(dm: DmTable, ids: string[]): Menu {
	const menu = new Menu();
	const chosen = () => ids.flatMap((id) => dm.table.creature(id) ?? []);
	const toggle = (condition: string) => {
		// Several at once: everybody gets it, unless everybody has it
		const all = chosen().every((creature) => creature.conditions.includes(condition));
		dm.table.change(() => {
			for (const creature of chosen()) if (creature.conditions.includes(condition) === all) toggleCondition(creature, condition);
		});
	};
	const own = [...new Set(chosen().flatMap((creature) => creature.conditions))].filter((name) => !(name in CONDITIONS));
	for (const name of [...own, ...Object.keys(CONDITIONS)]) {
		menu.addItem((item) =>
			item
				.setTitle(`${CONDITIONS[name] ?? "•"} ${name}`)
				.setChecked(chosen().some((creature) => creature.conditions.includes(name)))
				.onClick(() => toggle(name)),
		);
	}
	menu.addSeparator();
	menu.addItem((item) =>
		item
			.setTitle("Something else…")
			.setIcon("pencil")
			.onClick(() => later(askText(dm.app, "What's going on with them?", "Blessed").then((name) => name && toggle(name)))),
	);
	return menu;
}

/** "12/20", and a field to take hit points away or give them back. */
export function hitPoints(parent: HTMLElement, dm: DmTable, ids: string[]): void {
	const creatures = ids.flatMap((id) => dm.table.creature(id) ?? []);
	const [first] = creatures;
	if (!first) return;
	const row = parent.createDiv({ cls: "dm-table-hp" });
	const known = creatures.filter((creature) => creature.hp !== undefined);
	if (!known.length) return askMost(row, dm, creatures);
	if (creatures.length === 1) row.createSpan({ cls: "dm-table-hp-now", text: `${first.hp}/${first.maxHp ?? "?"}` });
	const field = createEl("input", { type: "number", placeholder: "HP", attr: { min: "0", "aria-label": "How many hit points" } });
	const change = (sign: number) => {
		const amount = Math.abs(Number(field.value));
		field.value = "";
		if (amount) dm.table.change(() => known.forEach((creature) => hurt(creature, amount * sign)));
	};
	iconButton(row, "minus", "Damage (Enter)", () => change(1));
	row.append(field);
	iconButton(row, "plus", "Heal (Shift+Enter)", () => change(-1));
	field.addEventListener("keydown", (event) => {
		if (event.key === "Enter") change(event.shiftKey ? -1 : 1);
	});
}

/** Nobody wrote down how many hit points they have. */
function askMost(row: HTMLElement, dm: DmTable, creatures: Creature[]): void {
	const field = row.createEl("input", { type: "number", placeholder: "Hit points", attr: { min: "1", "aria-label": "Most hit points" } });
	field.addEventListener("change", () => {
		const most = Number(field.value);
		if (most > 0) dm.table.change(() => creatures.forEach((creature) => Object.assign(creature, { hp: most, maxHp: most })));
	});
}
