/* Small windows that ask for one thing. */
import { FuzzySuggestModal, Modal, Setting, type App, type TFile } from "obsidian";
import { isPicture, peopleIn } from "../notes/stats";
import type { Creature, Face } from "../table/types";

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

/** Asks who's talking: somebody in the game, somebody with a note, or any picture. */
export class FaceChooser extends FuzzySuggestModal<Face> {
	private readonly faces: Face[];

	constructor(
		app: App,
		creatures: Creature[],
		/** They're on the screen already. */
		here: Face[],
		private readonly chosen: (face: Face) => void,
	) {
		super(app);
		this.setPlaceholder("Who's talking? Choose somebody with a picture");
		const pictures = app.vault.getFiles().filter(isPicture);
		const everybody = [
			...creatures.flatMap(({ name, picture }) => (picture ? [{ name, path: picture }] : [])),
			...peopleIn(app),
			...pictures.map(({ basename, path }) => ({ name: basename, path })),
		];
		const taken = new Set(here.map(({ path }) => path));
		this.faces = everybody.filter(({ path }) => !taken.has(path) && !!taken.add(path));
	}

	getItems(): Face[] {
		return this.faces;
	}

	getItemText(face: Face): string {
		return face.name;
	}

	onChooseItem(face: Face): void {
		this.chosen(face);
	}
}
