import { MarkdownView, setIcon, type TFile } from "obsidian";
import type DmTable from "../main";
import { hasSomething, scenesOf, type Scene } from "../notes/scenes";
import { findBlock } from "../notes/table-block";
import { later, redraw, textButton } from "../ui/dom";
import { fightButtons, markShown, musicButton, pictureButtons } from "../ui/scene-buttons";
import { heading, type Section } from "./panel";

/** The scenes of the session note, one of them open. */
export class ScenesSection implements Section {
	private scenes: Scene[] = [];
	private open = "";
	/** The note and the moment it was read. */
	private read = "";

	constructor(
		private readonly el: HTMLElement,
		private readonly dm: DmTable,
	) {}

	update(): void {
		const note = this.dm.app.vault.getFileByPath(this.dm.session);
		const version = note ? `${note.path} ${note.stat.mtime}` : "";
		if (version !== this.read) {
			this.read = version;
			if (note) later(this.load(note));
			else this.scenes = [];
		}
		this.draw(note);
	}

	private async load(note: TFile): Promise<void> {
		const { block, level } = findBlock(await this.dm.app.vault.cachedRead(note));
		this.scenes = (await scenesOf(this.dm.app, note, block, level)).filter(hasSomething);
		this.draw(note);
	}

	private draw(note: TFile | null): void {
		const other = this.openNote();
		const shows = [note?.path, this.open, other?.path === note?.path ? "" : other?.path, this.scenes.map(({ note: _, ...scene }) => scene.title + scene.line + JSON.stringify([scene.pictures.map((file) => file.path), scene.sounds.map((sound) => sound.name), scene.encounters]))];
		redraw(this.el, shows, () => {
			const head = heading(this.el, "Scenes");
			if (note) head.createEl("a", { cls: "dm-table-note", text: note.basename }).addEventListener("click", () => later(this.dm.goTo({ note, line: 0 })));
			if (!note) this.el.createDiv({ cls: "dm-table-hint", text: "Open the note for your session. Its headings become scenes, with the pictures, music and fights under them." });
			else if (!this.scenes.length) this.el.createDiv({ cls: "dm-table-hint", text: "Put a picture, a sound file or a line like “Fight: 3 goblins” under a heading, and it shows up here." });
			if (other && other !== note) textButton(this.el, `Use “${other.basename}”`, () => this.dm.useNote(other), { icon: "file-text", main: !note });
			for (const scene of this.scenes) this.drawScene(scene);
		});
		markShown(this.el, this.dm);
	}

	private drawScene(scene: Scene): void {
		const open = this.open === scene.title;
		const box = this.el.createDiv({ cls: "dm-table-scene" });
		box.toggleClass("is-open", open);
		const title = box.createEl("button", { cls: "dm-table-scene-title", attr: { "aria-expanded": String(open) } });
		setIcon(title.createSpan({ cls: "dm-table-button-icon" }), open ? "chevron-down" : "chevron-right");
		title.createSpan({ text: scene.title });
		title.addEventListener("click", () => {
			this.open = open ? "" : scene.title;
			this.update();
		});
		if (!open) return;
		if (scene.summary) box.createDiv({ cls: "dm-table-summary", text: scene.summary });
		if (scene.pictures.length) pictureButtons(box.createDiv({ cls: "dm-table-pictures" }), this.dm, scene);
		const buttons = box.createDiv({ cls: "dm-table-buttons" });
		musicButton(buttons, this.dm, scene);
		fightButtons(buttons, this.dm, scene);
		textButton(buttons, "Read", () => later(this.dm.goTo(scene)), { icon: "book-open", tip: "Go to this scene in the note" });
	}

	/** The note that's open in the middle of the screen. */
	private openNote(): TFile | null {
		const { workspace } = this.dm.app;
		const recent = workspace.getMostRecentLeaf()?.view;
		if (recent instanceof MarkdownView) return recent.file;
		const any = workspace.getLeavesOfType("markdown")[0]?.view;
		return any instanceof MarkdownView ? any.file : null;
	}
}
