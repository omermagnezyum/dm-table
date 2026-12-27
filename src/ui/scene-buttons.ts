/* What you can do with a scene: show its pictures, play its music, run its fights. In the note's table and in the side panel. */
import { Menu, setIcon, type TFile } from "obsidian";
import type DmTable from "../main";
import { looksLikeMap, type Encounter, type Scene } from "../notes/scenes";
import { recruit } from "../notes/recruit";
import { gather, join } from "../table/fight";
import { later, textButton } from "./dom";

const isMap = (dm: DmTable, file: TFile): boolean => file.path in dm.table.data.maps || looksLikeMap(file);

export function pictureButtons(parent: HTMLElement, dm: DmTable, scene: Scene): void {
	for (const file of scene.pictures) {
		const map = isMap(dm, file);
		const show = () => later(dm.show(map && dm.table.data.maps[file.path] ? { show: "map", path: file.path } : { show: "picture", path: file.path }));
		const open = () => later(dm.openMap(file));
		const button = parent.createEl("button", { cls: "dm-table-picture", attr: { "aria-label": map ? `${file.basename}: open the map` : `${file.basename}: show to the players`, "data-path": file.path } });
		button.createEl("img", { attr: { src: dm.app.vault.getResourcePath(file), loading: "lazy", alt: "" } });
		if (map) setIcon(button.createSpan({ cls: "dm-table-picture-sign" }), "map");
		button.addEventListener("click", () => {
			dm.useNote(scene.note);
			if (map) open();
			else show();
		});
		button.addEventListener("contextmenu", (event) => {
			event.preventDefault();
			new Menu()
				.addItem((item) => item.setTitle("Show to the players").setIcon("cast").onClick(show))
				.addItem((item) => item.setTitle("Open as battle map").setIcon("map").onClick(open))
				.showAtMouseEvent(event);
		});
	}
}

/** Marks the picture that the players see right now. */
export function markShown(parent: HTMLElement, dm: DmTable): void {
	const { stage, dark } = dm.table.data;
	const path = !dark && stage.show !== "nothing" ? stage.path : "";
	for (const button of parent.querySelectorAll<HTMLElement>(".dm-table-picture")) button.toggleClass("is-active", button.dataset.path === path);
}

export function musicButton(parent: HTMLElement, dm: DmTable, scene: Scene): void {
	const [first] = scene.sounds;
	if (!first) return;
	const count = scene.sounds.length;
	textButton(parent, count > 1 ? `${first.name} + ${count - 1}` : first.name, () => dm.music.play(scene.sounds), { icon: "music", tip: scene.sounds.map((sound) => sound.name).join("\n") });
}

export function fightButtons(parent: HTMLElement, dm: DmTable, scene: Scene): void {
	for (const encounter of scene.encounters) textButton(parent, encounter.name, () => later(runEncounter(dm, scene, encounter)), { icon: "swords", tip: "Start this fight" });
}

/** Puts the monsters and the party on the scene's map, if it has one, and asks for initiative. */
async function runEncounter(dm: DmTable, scene: Scene, encounter: Encounter): Promise<void> {
	dm.useNote(scene.note);
	const file = scene.pictures.find((picture) => isMap(dm, picture));
	if (file) await dm.openMap(file);
	await startFight(dm, encounter, !!file);
}

/** Starts a fight with these monsters, or lets them join the one that's going on. */
export async function startFight(dm: DmTable, encounter: Pick<Encounter, "creatures">, onMap = false): Promise<void> {
	const { table } = dm;
	const monsters = await recruit(dm, encounter.creatures, "foe");
	table.change((data) => {
		const { map } = table;
		const there = map && (onMap || table.on(map).some(({ creature }) => creature.side === "party")) ? map.path : undefined;
		if (map && onMap) {
			const middle = { x: map.width / map.grid.size / 2, y: map.height / map.grid.size / 2 };
			table.place(map, table.party, { x: middle.x / 2, y: middle.y });
			table.place(map, monsters, { x: middle.x * 1.5, y: middle.y });
		} else table.enlist(monsters);
		if (data.fight) {
			join(data.fight, monsters, dm.settings.sharedTurns);
			if (onMap) data.fight.map = there;
		} else data.fight = gather([...table.party, ...monsters], dm.settings.sharedTurns, there);
	});
	await dm.openPanel();
}
