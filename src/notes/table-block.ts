/*
 * The table of scenes in a note:
 *
 *   ```dm-table
 *   ```
 *
 * Every heading below it becomes a row with its pictures, its music and its fights. Nothing has to be kept up to date:
 * the table reads the note. A line "level: 3" between the two picks the headings with three #.
 */
import { MarkdownRenderChild, stripHeadingForLink, TFile, type MarkdownPostProcessorContext } from "obsidian";
import type DmTable from "../main";
import { fightButtons, markShown, musicButton, pictureButtons } from "../ui/scene-buttons";
import { later } from "../ui/dom";
import { scenesOf, type Scene } from "./scenes";

const NAME = "dm-table";

/** What "Insert a table of scenes" puts in the note. */
export const sceneTable = (): string => `\`\`\`${NAME}\n\`\`\`\n`;

/** Where the first table is in a note, and which headings it lists. */
export function findBlock(text: string): { block?: number; level?: number } {
	const lines = text.split("\n");
	const block = lines.findIndex((line) => line.trim() === `\`\`\`${NAME}`);
	return block < 0 ? {} : { block, level: levelIn(lines.slice(block + 1, block + 5).join("\n")) };
}

/** "level: 3" lists the headings with three #. */
function levelIn(source: string): number | undefined {
	const level = /^\s*level:\s*([1-6])/m.exec(source.split("```")[0]!)?.[1];
	return level ? Number(level) : undefined;
}

export function registerSceneTable(dm: DmTable): void {
	dm.registerMarkdownCodeBlockProcessor(NAME, (source, el, context) => {
		context.addChild(new SceneTable(dm, el, context, source));
	});
}

class SceneTable extends MarkdownRenderChild {
	constructor(
		private readonly dm: DmTable,
		el: HTMLElement,
		private readonly context: MarkdownPostProcessorContext,
		private readonly source: string,
	) {
		super(el);
	}

	onload(): void {
		this.registerEvent(this.dm.app.metadataCache.on("changed", (file) => file.path === this.context.sourcePath && later(this.draw())));
		this.register(this.dm.table.listen(() => markShown(this.containerEl, this.dm)));
		later(this.draw());
	}

	private async draw(): Promise<void> {
		const note = this.dm.app.vault.getAbstractFileByPath(this.context.sourcePath);
		if (!(note instanceof TFile)) return;
		const line = this.context.getSectionInfo(this.containerEl)?.lineStart ?? findBlock(await this.dm.app.vault.cachedRead(note)).block;
		const scenes = await scenesOf(this.dm.app, note, line, levelIn(this.source));
		this.containerEl.empty();
		if (!scenes.length) {
			this.containerEl.createDiv({ cls: "dm-table-hint", text: "Write headings below this table. Each one becomes a scene here, with the pictures, music and fights under it." });
			return;
		}
		this.drawTable(scenes);
		markShown(this.containerEl, this.dm);
	}

	private drawTable(scenes: Scene[]): void {
		const { dm } = this;
		const columns = [
			{ title: "Show", has: scenes.some((scene) => scene.pictures.length), draw: pictureButtons },
			{ title: "Play", has: scenes.some((scene) => scene.sounds.length), draw: musicButton },
			{ title: "Fight", has: scenes.some((scene) => scene.encounters.length), draw: fightButtons },
		].filter((column) => column.has);
		const table = this.containerEl.createEl("table", { cls: "dm-table-scenes" });
		const head = table.createEl("thead").createEl("tr");
		for (const title of ["Scene", ...columns.map((column) => column.title)]) head.createEl("th", { text: title });
		const body = table.createEl("tbody");
		for (const scene of scenes) {
			const row = body.createEl("tr");
			const name = row.createEl("td");
			// With an address of its own, hovering it shows the scene
			const address = `#${stripHeadingForLink(scene.title)}`;
			const link = name.createEl("a", { cls: "internal-link", text: scene.title, href: address, attr: { "data-href": address } });
			link.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
				dm.useNote(scene.note);
				later(dm.goTo(scene));
			});
			if (scene.summary) name.createDiv({ cls: "dm-table-summary", text: scene.summary });
			for (const column of columns) column.draw(row.createEl("td").createDiv({ cls: "dm-table-buttons" }), dm, scene);
		}
	}
}
