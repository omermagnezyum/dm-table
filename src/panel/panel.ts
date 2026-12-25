/* The side panel: the players, the fight, the scenes and the music. It stays while the DM reads other notes. */
import { ItemView, type WorkspaceLeaf } from "obsidian";
import type DmTable from "../main";
import { FightSection } from "./fight-section";
import { MusicSection } from "./music-section";
import { PlayersSection } from "./players-section";
import { ScenesSection } from "./scenes-section";

export const PANEL = "dm-table-vtt-panel";

/** A part of the panel. It draws itself again when update() is called and something it shows has changed. */
export interface Section {
	update(): void;
}

export class Panel extends ItemView {
	navigation = false;
	icon = "dices";
	private sections: Section[] = [];

	constructor(
		leaf: WorkspaceLeaf,
		private readonly dm: DmTable,
	) {
		super(leaf);
	}

	getViewType(): string {
		return PANEL;
	}

	getDisplayText(): string {
		return "DM Table";
	}

	async onOpen(): Promise<void> {
		const { contentEl, dm } = this;
		contentEl.empty();
		contentEl.addClass("dm-table-panel");
		const update = () => this.sections.forEach((section) => section.update());
		this.sections = [
			new PlayersSection(contentEl.createDiv({ cls: "dm-table-section" }), dm),
			new FightSection(contentEl.createDiv({ cls: "dm-table-section" }), dm),
			new ScenesSection(contentEl.createDiv({ cls: "dm-table-section" }), dm),
			new MusicSection(contentEl.createDiv({ cls: "dm-table-section" }), dm),
		];
		this.register(dm.table.listen(update));
		this.register(dm.music.listen(update));
		this.register(dm.page.listen(update));
		this.registerEvent(this.app.metadataCache.on("changed", (file) => file.path === dm.session && update()));
		this.registerEvent(this.app.workspace.on("layout-change", update));
		// The clock of a turn
		this.registerInterval(window.setInterval(() => dm.table.data.fight?.clock && this.sections[1]?.update(), 250));
		update();
	}
}

export function heading(parent: HTMLElement, text: string): HTMLElement {
	const row = parent.createDiv({ cls: "dm-table-heading" });
	row.createEl("h6", { text });
	return row;
}
