/* The window where the DM writes down who's in the party. */
import { Modal, Setting } from "obsidian";
import type DmTable from "../main";
import { recruit } from "../notes/recruit";
import { iconButton, later } from "./dom";

interface Row {
	id?: string;
	name: string;
	maxHp: string;
}

export class PartyEditor extends Modal {
	private rows: Row[];
	private list!: HTMLElement;

	constructor(
		private readonly dm: DmTable,
		private readonly done: () => void = () => {},
	) {
		super(dm.app);
		this.rows = dm.table.party.map(({ id, name, maxHp }) => ({ id, name, maxHp: maxHp === undefined ? "" : String(maxHp) }));
	}

	onOpen(): void {
		this.setTitle("Who's in the party?");
		this.contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "Write the names of your players' characters. If your vault has a note with the same name and a picture in it, the token gets that picture.",
		});
		this.list = this.contentEl.createDiv();
		if (!this.rows.length) this.rows.push({ name: "", maxHp: "" });
		this.draw();
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText("Add another").onClick(() => this.add()))
			.addButton((button) =>
				button
					.setButtonText("Save")
					.setCta()
					.onClick(() => later(this.save())),
			);
	}

	private draw(): void {
		this.list.empty();
		for (const row of this.rows) {
			const line = this.list.createDiv({ cls: "dm-table-party-row" });
			const name = line.createEl("input", { type: "text", placeholder: "Name", value: row.name, attr: { "aria-label": "Name" } });
			name.addEventListener("input", () => (row.name = name.value));
			name.addEventListener("keydown", (event) => {
				if (event.key === "Enter" && name.value.trim()) this.add();
			});
			const hp = line.createEl("input", { type: "number", placeholder: "Hit points", value: row.maxHp, attr: { "aria-label": "Most hit points", min: "1" } });
			hp.addEventListener("input", () => (row.maxHp = hp.value));
			iconButton(line, "x", "Remove", () => {
				this.rows = this.rows.filter((other) => other !== row);
				this.draw();
			});
		}
	}

	private add(): void {
		this.rows.push({ name: "", maxHp: "" });
		this.draw();
		this.list.querySelector<HTMLInputElement>(".dm-table-party-row:last-child input")?.focus();
	}

	private async save(): Promise<void> {
		const { table } = this.dm;
		const rows = this.rows.filter((row) => row.name.trim());
		const found = await recruit(this.dm, rows.map((row) => ({ name: row.name.trim(), count: 1 })), "party");
		table.change((data) => {
			table.forget(table.party.filter((one) => !rows.some((row) => row.id === one.id)).map((one) => one.id));
			rows.forEach((row, i) => {
				const character = (row.id && table.creature(row.id)) || found[i]!;
				character.name = row.name.trim();
				character.picture ??= found[i]!.picture; // their note may have one by now
				const most = Number(row.maxHp) || undefined;
				if (most !== character.maxHp && (most || row.id)) {
					character.maxHp = most;
					character.hp = most;
				}
				data.creatures[character.id] = character;
			});
		});
		this.close();
		this.done();
	}
}
