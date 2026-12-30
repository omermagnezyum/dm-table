/*
 * DM Table. The plugin itself: it loads and saves the game, and opens the parts of the screen.
 *
 *   table/    what's going on in the game: plain data and rules
 *   map/      the tab with the battle map
 *   panel/    the side panel with the scenes, the fight and the music
 *   players/  what the players see: a second window, and a page they open from a link
 *   notes/    reading scenes and creatures from the vault
 *
 * docs/how-it-works.md has the longer story.
 */
import { MarkdownView, Notice, Platform, Plugin, TFile, type WorkspaceLeaf } from "obsidian";
import { MapTab, MAP_TAB } from "./map/map-tab";
import { newMap } from "./map/new-map";
import { Music } from "./music/music";
import { VaultPictures } from "./notes/pictures";
import type { Scene } from "./notes/scenes";
import { isPicture } from "./notes/stats";
import { registerSceneTable, sceneTable } from "./notes/table-block";
import { Panel, PANEL } from "./panel/panel";
import { PlayersPage } from "./players/players-page";
import { PlayersScreen, PLAYERS_SCREEN } from "./players/screen";
import { DEFAULT_SETTINGS, SettingsTab, type Settings } from "./settings";
import type { Typed } from "./table/creatures";
import { pass } from "./table/fight";
import { Live } from "./table/live";
import { followed, rename } from "./table/rename";
import { Table } from "./table/table";
import { emptyTable, type Creature, type Stage, type TableData } from "./table/types";
import { later } from "./ui/dom";
import { PracticeWindow } from "./ui/practice";
import { ResetWindow } from "./ui/reset";

interface Saved {
	settings?: Partial<Settings>;
	table?: Partial<TableData>;
	/** The path of the note whose scenes are in the side panel. */
	session?: string;
	practice?: Before;
	added?: Typed[];
}

/** The game as it was when the practice started. */
interface Before {
	table: TableData;
	/** The map that was open. */
	open: string;
}

/** The game is saved this long after the last change. */
const SAVE_AFTER = 800;

export default class DmTable extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	table!: Table;
	live = new Live();
	pictures!: VaultPictures;
	music!: Music;
	page!: PlayersPage;
	/** The path of the session note. */
	session = "";
	/** What comes back after the practice. Missing when the DM isn't practicing. */
	practice?: Before;
	/** The kinds of monsters that were added to a map last. */
	added: Typed[] = [];
	private saving = 0;

	async onload(): Promise<void> {
		await this.loadGame();
		this.pictures = new VaultPictures(this.app, () => this.table.tell());
		this.music = new Music(this);
		this.page = new PlayersPage(this);
		this.table.watched = () => !!this.playersScreen || this.page.guests.length > 0;
		this.register(this.table.listen(() => this.saveSoon()));

		this.registerView(MAP_TAB, (leaf) => new MapTab(leaf, this));
		this.registerView(PANEL, (leaf) => new Panel(leaf, this));
		this.registerView(PLAYERS_SCREEN, (leaf) => new PlayersScreen(leaf, this));
		registerSceneTable(this);
		this.addSettingTab(new SettingsTab(this));
		this.addRibbonIcon("dices", "Open DM Table", () => later(this.openAll()));
		this.addCommands();
		this.followFiles();
		// The programs that make the link would go on without Obsidian
		this.registerEvent(this.app.workspace.on("quit", () => this.page.close()));
		this.registerDomEvent(window, "beforeunload", () => this.page.close());
	}

	onunload(): void {
		window.clearTimeout(this.saving);
		this.music.stop();
		this.page.close();
	}

	private addCommands(): void {
		this.addCommand({ id: "open", name: "Open the map and the side panel", callback: () => later(this.openAll()) });
		this.addCommand({ id: "players-screen", name: "Open the players' screen", callback: () => later(this.openPlayersScreen()) });
		this.addCommand({ id: "dark", name: "Black screen for the players, on or off", callback: () => this.table.set((data) => (data.dark = !data.dark)) });
		this.addCommand({ id: "invite", name: "Copy a link for the players", callback: () => later(this.page.invite()) });
		this.addCommand({
			id: "next-turn",
			name: "Next turn",
			checkCallback: (checking) => {
				const { fight, creatures } = this.table.data;
				if (!fight?.round) return false;
				if (!checking) this.table.change(() => pass(fight, creatures));
				return true;
			},
		});
		this.addCommand({
			id: "rest",
			name: "Long rest: give the party all their hit points back",
			callback: () => this.table.change(() => this.table.party.forEach((character) => (character.hp = character.maxHp))),
		});
		this.addCommand({ id: "reset", name: "Reset maps and fights", callback: () => new ResetWindow(this).open() });
		this.addCommand({ id: "practice", name: "Practice: try anything, then put it all back", callback: () => this.togglePractice() });
		this.addCommand({
			id: "use-note",
			name: "Use this note as the session",
			checkCallback: (checking) => {
				const note = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
				if (!note) return false;
				if (!checking) this.useNote(note);
				return true;
			},
		});
		this.addCommand({ id: "insert-table", name: "Insert a table of scenes", editorCallback: (editor) => editor.replaceSelection(sceneTable()) });
	}

	/* Saving */

	private async loadGame(): Promise<void> {
		const saved = ((await this.loadData()) ?? {}) as Saved;
		this.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
		this.session = saved.session ?? "";
		this.practice = saved.practice;
		this.added = saved.added ?? [];
		const data = { ...emptyTable(), ...saved.table };
		if (this.table) this.table.replace(data);
		else this.table = new Table(data, () => this.settings.feetPerSquare);
	}

	private saveSoon(): void {
		window.clearTimeout(this.saving);
		this.saving = window.setTimeout(() => later(this.save()), SAVE_AFTER);
	}

	async save(): Promise<void> {
		window.clearTimeout(this.saving);
		await this.saveData({ settings: this.settings, session: this.session, practice: this.practice, added: this.added, table: this.table.data } satisfies Saved);
	}

	/** The saved file changed under us: Obsidian Sync brought it from another computer. */
	async onExternalSettingsChange(): Promise<void> {
		await this.loadGame();
	}

	/** Maps and pictures keep working when their file gets another name. */
	private followFiles(): void {
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFile) || !isPicture(file)) return;
				menu.addItem((item) => item.setTitle("Open as battle map").setIcon("map").onClick(() => later(this.openMap(file))));
				menu.addItem((item) => item.setTitle("Show to the players").setIcon("cast").onClick(() => later(this.show({ show: "picture", path: file.path }))));
			}),
		);
		this.registerEvent(this.app.vault.on("modify", (file) => this.pictures.forget(file.path)));
		this.registerEvent(this.app.vault.on("rename", (file, before) => this.renamed(before, file.path)));
	}

	private renamed(before: string, after: string): void {
		const { table, practice } = this;
		this.pictures.forget(before);
		this.session = followed(this.session, before, after);
		if (practice) {
			rename(practice.table, before, after);
			practice.open = followed(practice.open, before, after);
		}
		if (!rename(table.data, before, after)) return;
		table.open = followed(table.open, before, after);
		table.tell();
	}

	/* Practice: try anything, and put it all back */

	startPractice(): void {
		this.practice = { table: structuredClone(this.table.data), open: this.table.open };
		later(this.save());
		this.table.tell();
		new Notice("You're practicing. Try anything: you can put it all back afterwards.");
	}

	endPractice(keep: boolean): void {
		const { practice, table } = this;
		if (!practice) return;
		this.practice = undefined;
		if (!keep) {
			table.open = practice.open;
			table.rewind(practice.table);
		} else table.tell();
		later(this.save());
	}

	/** Starts it, or asks how to end it. */
	togglePractice(): void {
		if (this.practice) new PracticeWindow(this).open();
		else this.startPractice();
	}

	/** Remembers the last few kinds of monsters, newest first, so one click adds another. */
	addedNow(creatures: Creature[]): void {
		const kinds = [...creatures].reverse().map(({ name, maxHp, ac }) => ({ name, count: 1, hp: maxHp, ac }));
		const names = new Set<string>();
		this.added = [...kinds, ...this.added].filter(({ name }) => !names.has(name) && !!names.add(name)).slice(0, 3);
	}

	/* Opening the parts of the screen */

	async openAll(): Promise<void> {
		await this.openPanel();
		await this.openMapTab();
	}

	async openPanel(): Promise<void> {
		await this.app.workspace.ensureSideLeaf(PANEL, "right", { active: false, reveal: true });
	}

	async openMapTab(): Promise<void> {
		const { workspace } = this.app;
		const leaf = workspace.getLeavesOfType(MAP_TAB)[0] ?? this.newTab();
		if (leaf.view.getViewType() !== MAP_TAB) await leaf.setViewState({ type: MAP_TAB, active: true });
		await workspace.revealLeaf(leaf);
	}

	/** A new tab, or this one if it's empty. */
	private newTab(): WorkspaceLeaf {
		const { workspace } = this.app;
		const current = workspace.getMostRecentLeaf();
		return current?.view.getViewType() === "empty" ? current : workspace.getLeaf("tab");
	}

	/** Opens a picture as a battle map. The first time, its squares are looked for. */
	async openMap(file: TFile): Promise<void> {
		if (!this.table.data.maps[file.path]) {
			let picture: ImageBitmap;
			try {
				picture = await this.pictures.full(file);
			} catch {
				return void new Notice(`I can't open “${file.name}” as a picture. It may be too big, or of another kind.`);
			}
			const map = await newMap(file, picture);
			this.table.set((data) => (data.maps[file.path] = map));
		}
		this.table.open = file.path;
		this.table.tell();
		if (!this.app.workspace.getLeavesOfType(PANEL).length) await this.openPanel();
		await this.openMapTab();
	}

	/** From now on, the side panel has the scenes of this note. */
	useNote(note: TFile): void {
		if (this.session === note.path) return;
		this.session = note.path;
		this.table.tell();
		later(this.openPanel());
	}

	/** Goes to the heading of a scene. */
	async goTo(scene: Pick<Scene, "note" | "line">): Promise<void> {
		await this.app.workspace.openLinkText(scene.note.path, "", false, { eState: { line: scene.line } });
	}

	/* The players */

	/** Shows something to the players. Their screen opens if nobody is looking yet. */
	async show(stage: Stage): Promise<void> {
		this.table.set((data) => {
			data.stage = stage;
			data.dark = false;
		});
		if (!this.playersScreen && !this.page.isOpen) await this.openPlayersScreen();
	}

	get playersScreen(): PlayersScreen | undefined {
		const view = this.app.workspace.getLeavesOfType(PLAYERS_SCREEN)[0]?.view;
		return view instanceof PlayersScreen ? view : undefined;
	}

	async openPlayersScreen(): Promise<void> {
		const { workspace } = this.app;
		const open = workspace.getLeavesOfType(PLAYERS_SCREEN)[0];
		if (open) return workspace.revealLeaf(open);
		if (!Platform.isDesktopApp) return void new Notice("A second window needs Obsidian on a computer.");
		const leaf = workspace.openPopoutLeaf({ size: { width: 1280, height: 720 } });
		await leaf.setViewState({ type: PLAYERS_SCREEN, active: true });
	}
}
