/* Small windows that ask for one thing. */
import { FuzzySuggestModal, Modal, Setting, type App, type TFile } from "obsidian";
import { isPicture } from "../notes/stats";

/** Asks for a word or two. Gives null when the DM changes their mind. */
export function askText(app: App, title: string, placeholder: string): Promise<string | null> {
	return new Promise((resolve) => {
		const modal = new Modal(app);
		let text = "";
		let answer: string | null = null;
		const done = () => {
			answer = text.trim() || null;
			modal.close();
		};
		modal.setTitle(title);
		modal.onClose = () => resolve(answer);
		new Setting(modal.contentEl)
			.setClass("dm-table-ask")
			.addText((field) => {
				field.setPlaceholder(placeholder).onChange((value) => (text = value));
				field.inputEl.addEventListener("keydown", (event) => event.key === "Enter" && done());
				window.setTimeout(() => field.inputEl.focus());
			})
			.addButton((button) => button.setButtonText("OK").setCta().onClick(done));
		modal.open();
	});
}

/** Asks for a picture from the vault. */
export class PictureChooser extends FuzzySuggestModal<TFile> {
	constructor(
		app: App,
		private readonly chosen: (file: TFile) => void,
	) {
		super(app);
		this.setPlaceholder("Choose a picture from your vault");
	}

	getItems(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter(isPicture)
			.sort((a, b) => b.stat.mtime - a.stat.mtime);
	}

	getItemText(file: TFile): string {
		return file.path;
	}

	onChooseItem(file: TFile): void {
		this.chosen(file);
	}
}
