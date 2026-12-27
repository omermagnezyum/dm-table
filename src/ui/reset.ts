/* The window behind "Reset": it asks what goes back to the start. */
import { Modal, Notice, Setting, type ButtonComponent } from "obsidian";
import type DmTable from "../main";
import { hasChanged } from "../table/start";

export class ResetWindow extends Modal {
	private readonly what = { maps: true, fight: true };
	private go!: ButtonComponent;

	constructor(private readonly dm: DmTable) {
		super(dm.app);
	}

	onOpen(): void {
		const { creatures, maps } = this.dm.table.data;
		const changed = Object.values(maps).filter((map) => hasChanged(map, creatures)).length;
		const count = changed > 1 ? `${changed} maps have` : changed ? "One map has" : "No map has";
		this.setTitle("Reset maps and fights");
		this.choice("maps", "Every map", `Tokens, areas and fog go back to how you prepared them: before the players saw the map, or before the fight. ${count} changed since.`);
		this.choice("fight", "Fight, hit points and conditions", "The fight ends. Everybody has all their hit points again, and no conditions.");
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((button) => {
				this.go = button.setButtonText("Reset").setCta().onClick(() => this.reset());
			});
	}

	private choice(key: "maps" | "fight", name: string, description: string): void {
		new Setting(this.contentEl)
			.setName(name)
			.setDesc(description)
			.addToggle((toggle) =>
				toggle.setValue(true).onChange((on) => {
					this.what[key] = on;
					this.go.setDisabled(!this.what.maps && !this.what.fight);
				}),
			);
	}

	private reset(): void {
		this.dm.table.reset(this.what);
		this.close();
		new Notice("Back to the start. Undo takes it back.");
	}
}
