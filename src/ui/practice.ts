/* The window that asks what happens to a practice round. */
import { Modal, Setting } from "obsidian";
import type DmTable from "../main";

export class PracticeWindow extends Modal {
	constructor(private readonly dm: DmTable) {
		super(dm.app);
	}

	onOpen(): void {
		this.setTitle("End the practice?");
		this.contentEl.createEl("p", { text: "Maps, tokens, fights, the party and what the players see can all go back to how they were before you started." });
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText("Go on").onClick(() => this.close()))
			.addButton((button) => button.setButtonText("Keep what I did").onClick(() => this.end(true)))
			.addButton((button) => button.setButtonText("Put it all back").setCta().onClick(() => this.end(false)));
	}

	private end(keep: boolean): void {
		this.dm.endPractice(keep);
		this.close();
	}
}
