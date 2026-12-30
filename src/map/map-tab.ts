/* The tab with the battle map: a row of tools, the map, and a card for whoever is picked. */
import { ItemView, Menu, Notice, Scope, TFile, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type DmTable from "../main";
import { isPicture } from "../notes/stats";
import { fullName } from "../table/creatures";
import { COVERED, OPENED, paint, write } from "../table/fog";
import type { Box } from "../table/types";
import { AreaTool, MoveTool, PointTool, RulerTool } from "../tools/tools";
import type { Tool } from "../tools/board";
import { PictureChooser } from "../ui/ask";
import { conditionsMenu, hitPoints } from "../ui/creature-menus";
import { iconButton, later, redraw, textButton } from "../ui/dom";
import { ResetWindow } from "../ui/reset";
import { DmBoard } from "./dm-board";
import { FogTool, GRID_BOX, GridTool } from "./dm-tools";
import { mapMenu, takeOff } from "./menus";
import { addOptions, areaOptions, fogOptions, gridOptions, type Brush } from "./options";
import sample from "./sample.webp";

export const MAP_TAB = "dm-table-vtt-map";

type ToolName = "move" | "ruler" | "area" | "point" | "fog" | "grid" | "add";

const TOOLS: { name: ToolName; icon: string; key: string; label: string }[] = [
	{ name: "move", icon: "mouse-pointer-2", key: "V", label: "Move (V)" },
	{ name: "add", icon: "user-plus", key: "N", label: "Add characters and monsters (N)" },
	{ name: "ruler", icon: "ruler", key: "R", label: "Measure (R)" },
	{ name: "area", icon: "circle-dashed", key: "A", label: "Area of a spell (A)" },
	{ name: "point", icon: "locate", key: "P", label: "Point at a spot (P)" },
	{ name: "fog", icon: "cloud-fog", key: "F", label: "Fog (F)" },
	{ name: "grid", icon: "grid", key: "G", label: "Line up the squares (G)" },
];

const isTyping = (event: Event): boolean => !!(event.target as HTMLElement | null)?.closest?.("input, textarea, select");

export class MapTab extends ItemView {
	navigation = false;
	icon = "map";
	private board!: DmBoard;
	private tools!: Record<ToolName, Tool>;
	private picked: ToolName = "move";
	private brush: Brush = OPENED;
	private bar!: HTMLElement;
	private options!: HTMLElement;
	private card!: HTMLElement;
	private welcome!: HTMLElement;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly dm: DmTable,
	) {
		super(leaf);
		this.scope = new Scope(this.app.scope);
	}

	getViewType(): string {
		return MAP_TAB;
	}

	getDisplayText(): string {
		const file = this.app.vault.getAbstractFileByPath(this.dm.table.open);
		return file instanceof TFile ? file.basename : "Battle map";
	}

	/** Obsidian keeps this, so the same map is there after a restart. */
	getState(): Record<string, unknown> {
		return { ...super.getState(), map: this.dm.table.open };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const path = (state as { map?: unknown } | null)?.map;
		if (typeof path === "string" && !this.dm.table.open && this.dm.table.data.maps[path]) {
			this.dm.table.open = path;
			this.dm.table.tell();
		}
		await super.setState(state, result);
	}

	async onOpen(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("dm-table-map");
		this.bar = contentEl.createDiv({ cls: "dm-table-bar" });
		this.options = contentEl.createDiv({ cls: "dm-table-options" });
		const area = contentEl.createDiv({ cls: "dm-table-ground" });
		const canvas = area.createEl("canvas", { attr: { tabindex: "0" } });
		this.card = area.createDiv({ cls: "dm-table-card" });
		this.welcome = area.createDiv({ cls: "dm-table-welcome" });
		this.drawWelcome();

		const board = (this.board = new DmBoard(this.dm, canvas));
		board.onSelect = () => this.drawCard();
		const fog = new FogTool(board, (box) => this.paintFog(box));
		this.tools = {
			move: new MoveTool(board, { pickSeveral: true }),
			add: new MoveTool(board, { pickSeveral: true }),
			ruler: new RulerTool(board),
			area: new AreaTool(board),
			point: new PointTool(board),
			fog,
			grid: new GridTool(board, (box) => this.lineUp(box)),
		};
		this.register(() => board.destroy());
		this.register(this.dm.table.listen(() => this.update()));
		this.register(this.dm.live.listen((news) => (news.kind === "ping" ? board.ping(news.at, news.color, news.name) : board.redraw())));
		const watcher = new ResizeObserver(() => board.resize());
		watcher.observe(area);
		this.register(() => watcher.disconnect());
		this.registerKeys();
		// Also when nothing in this tab has the keyboard
		this.registerDomEvent(contentEl.doc, "paste", (event) => {
			if (this.app.workspace.getActiveViewOfType(MapTab) === this) this.takePictures(event, event.clipboardData);
		});
		this.registerDomEvent(contentEl, "dragover", (event) => event.preventDefault());
		this.registerDomEvent(contentEl, "drop", (event) => this.takePictures(event, event.dataTransfer));
		this.registerDomEvent(canvas, "pointerdown", () => canvas.focus());
		this.pick("move");
		this.update();
		canvas.focus();
	}

	private update(): void {
		const { map } = this.dm.table;
		this.welcome.toggle(!map);
		this.bar.toggle(!!map);
		this.options.toggle(!!map);
		this.board.update();
		const { stage, dark } = this.dm.table.data;
		const { canUndo } = this.dm.table;
		const party = this.dm.table.party.map((character) => character.id);
		const here = map?.tokens.map((token) => token.creature);
		const { era } = this.dm.table;
		redraw(this.bar, [era, map?.path, this.picked, canUndo, stage, dark, !!this.dm.practice], () => this.drawBar());
		redraw(this.options, [era, map && [map.path, map.grid, map.showGrid, map.fog.on, map.fog.sight, map.areas.length], this.picked, this.brush, party, here, this.areaTool], () => this.drawOptions());
		this.drawCard();
		// The tab gets the name of the map. Obsidian has no official way to say that a title changed.
		(this.leaf as { updateHeader?: () => void }).updateHeader?.();
	}

	/* The tools */

	private pick(name: ToolName): void {
		this.board.stopTool();
		this.picked = name;
		this.board.tool = this.tools[name];
		this.board.showCursor();
		if (name !== "ruler") this.dm.live.measure("dm", null, true);
		this.update();
	}

	private drawBar(): void {
		const { table } = this.dm;
		const { map } = table;
		if (!map) return;
		const maps = textButton(this.bar, this.getDisplayText(), (event) => this.mapsMenu().showAtMouseEvent(event), { icon: "map", tip: "Another map" });
		maps.addClass("dm-table-maps");
		const tools = this.bar.createDiv({ cls: "dm-table-tools", attr: { role: "toolbar" } });
		for (const { name, icon, label } of TOOLS) {
			const button = iconButton(tools, icon, label, () => this.pick(name));
			button.toggleClass("is-active", this.picked === name);
			button.setAttribute("aria-pressed", String(this.picked === name));
		}
		const undo = iconButton(tools, "undo-2", "Undo (Ctrl+Z)", () => table.undo());
		undo.disabled = !table.canUndo;
		iconButton(tools, "rotate-ccw", "Reset maps and fights", () => new ResetWindow(this.dm).open());
		iconButton(tools, "maximize", "Show the whole map (0)", () => this.board.showAll());
		if (this.dm.practice) textButton(this.bar, "Practice", () => this.dm.togglePractice(), { icon: "flask-conical", tip: "Click to end it, and to put everything back" }).addClass("dm-table-practice");
		const { stage, dark } = table.data;
		const showing = !dark && stage.show === "map" && stage.path === map.path;
		textButton(
			this.bar,
			showing ? "The players see this" : "Show to the players",
			() => (showing ? table.set((data) => (data.dark = true)) : later(this.dm.show({ show: "map", path: map.path }))),
			{ icon: showing ? "eye" : "cast", main: !showing, tip: showing ? "Click to turn their screen black" : "On their screen, and on their own page" },
		);
	}

	private drawOptions(): void {
		const { map } = this.dm.table;
		if (!map) return;
		if (this.picked === "add" || (this.picked === "move" && !map.tokens.length)) addOptions(this.options, this.dm, this.board, map);
		else if (this.picked === "area") areaOptions(this.options, this.dm, this.tools.area as AreaTool, () => this.update());
		else if (this.picked === "fog") {
			fogOptions(this.options, this.dm, map, this.brush, (brush) => {
				this.brush = brush;
				this.update();
			});
		} else if (this.picked === "grid") gridOptions(this.options, this.dm, map);
	}

	/** What the area tool is set to. */
	private get areaTool(): unknown {
		const { shape, feet } = this.tools.area as AreaTool;
		return [shape, feet];
	}

	private paintFog(box: Box): void {
		const { table } = this.dm;
		const { map } = table;
		if (!map?.fog.on || !this.board.map) return;
		const { columns } = this.board.map;
		table.change(() => {
			const squares = table.squares(map);
			paint(squares, columns, box, this.brush === COVERED ? COVERED : OPENED);
			map.fog.squares = write(squares);
		});
	}

	/** The box was drawn over a few squares of the picture, so now their size is known. */
	private lineUp(box: Box): void {
		const { table } = this.dm;
		const { map } = table;
		if (!map || box.width < 0.3) return;
		const size = (box.width * map.grid.size) / GRID_BOX;
		const start = (at: number, from: number) => {
			const edge = (at * map.grid.size + from) % size;
			return Math.min(edge, size - edge) < size * 0.05 ? 0 : edge - size;
		};
		table.change(() => table.regrid(map, { size, x: start(box.x, map.grid.x), y: start(box.y, map.grid.y) }));
	}

	private registerKeys(): void {
		const scope = this.scope!;
		// Never while somebody is typing
		const on = (modifiers: ("Mod" | "Shift")[] | null, key: string, run: (event: KeyboardEvent) => void) =>
			scope.register(modifiers, key, (event) => {
				if (isTyping(event)) return undefined;
				run(event);
				return false;
			});
		for (const { name, key } of TOOLS) on([], key, () => this.pick(name));
		on([], "0", () => this.board.showAll());
		on(["Mod"], "z", () => this.dm.table.undo());
		on(["Mod", "Shift"], "z", () => this.dm.table.redo());
		on(["Mod"], "y", () => this.dm.table.redo());
		on([], "Delete", () => takeOff(this.dm, [...this.board.selection]));
		on([], "Backspace", () => takeOff(this.dm, [...this.board.selection]));
		on([], "Escape", () => this.escape());
		on([], "ArrowLeft", () => this.step(-1, 0));
		on([], "ArrowRight", () => this.step(1, 0));
		on([], "ArrowUp", () => this.step(0, -1));
		on([], "ArrowDown", () => this.step(0, 1));
	}

	private escape(): void {
		if (this.board.busy) return this.board.stopTool();
		if (this.picked !== "move") return this.pick("move");
		this.board.selection.clear();
		this.board.redraw();
		this.drawCard();
	}

	/** The arrow keys move whoever is picked, one square at a time. */
	private step(x: number, y: number): void {
		const { board } = this;
		const moves = (board.map?.tokens ?? []).filter((token) => board.selection.has(token.id)).map((token) => [token.id, { x: token.x + x, y: token.y + y }]);
		if (moves.length) board.moveTokens(Object.fromEntries(moves) as Record<string, { x: number; y: number }>);
	}

	/* The card for whoever is picked */

	private drawCard(): void {
		const { board, card, dm } = this;
		const ids = [...board.selection];
		const [first] = ids.flatMap((id) => dm.table.creature(id) ?? []);
		card.toggle(!!first);
		redraw(card, [dm.table.era, ids.map((id) => dm.table.creature(id))], () => {
			if (!first) return;
			card.createSpan({ cls: "dm-table-card-name", text: ids.length > 1 ? `${ids.length} tokens` : fullName(first) });
			if (first.ac && ids.length === 1) card.createSpan({ cls: "dm-table-card-ac", text: `AC ${first.ac}` });
			hitPoints(card, dm, ids);
			iconButton(card, "activity", "Conditions", (event) => conditionsMenu(dm, ids).showAtMouseEvent(event));
			const hidden = ids.every((id) => dm.table.creature(id)?.hidden);
			iconButton(card, hidden ? "eye-off" : "eye", hidden ? "The players don't see them. Click to show." : "The players see them. Click to hide.", () =>
				dm.table.change(() => ids.forEach((id) => Object.assign(dm.table.creature(id) ?? {}, { hidden: !hidden || undefined }))),
			);
			iconButton(card, "more-horizontal", "More", (event) => mapMenu(dm, board, { x: 0, y: 0 }, ids).showAtMouseEvent(event));
		});
	}

	/* Choosing a map */

	private drawWelcome(): void {
		const box = this.welcome.createDiv();
		box.createEl("h2", { text: "Paste a battle map" });
		box.createEl("p", { text: "Copy a picture and press Ctrl+V. You can also drop a file here." });
		const buttons = box.createDiv({ cls: "dm-table-welcome-buttons" });
		textButton(buttons, "Choose from the vault", () => this.choose(), { icon: "folder-open", main: true });
		textButton(buttons, "Try it with a sample map", () => later(this.save("Sample map 24x16.webp", sample.slice().buffer)), { icon: "sparkles" });
	}

	private choose(): void {
		new PictureChooser(this.app, (file) => later(this.dm.openMap(file))).open();
	}

	private mapsMenu(): Menu {
		const { table } = this.dm;
		const menu = new Menu();
		for (const path of Object.keys(table.data.maps)) {
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) continue;
			menu.addItem((item) =>
				item
					.setTitle(file.basename)
					.setChecked(path === table.open)
					.onClick(() => later(this.dm.openMap(file))),
			);
		}
		menu.addSeparator();
		menu.addItem((item) => item.setTitle("Choose from the vault…").setIcon("folder-open").onClick(() => this.choose()));
		if (!this.dm.practice) menu.addItem((item) => item.setTitle("Practice").setIcon("flask-conical").onClick(() => this.dm.startPractice()));
		menu.addItem((item) =>
			item
				.setTitle("Clear this map")
				.setIcon("eraser")
				.onClick(() => this.clear()),
		);
		return menu;
	}

	/** Forgets everything about the map, but keeps the picture. */
	private clear(): void {
		const { table } = this.dm;
		table.change((data) => {
			delete data.maps[table.open];
			table.tidy();
		});
		new Notice("The map is cleared. Its picture is still in your vault.");
	}

	/** A pasted or dropped picture. */
	private takePictures(event: Event, data: DataTransfer | null): void {
		if (isTyping(event)) return;
		const picture = [...(data?.files ?? [])].find((file) => file.type.startsWith("image/"));
		if (picture) {
			event.preventDefault();
			later(picture.arrayBuffer().then((bytes) => this.save(picture.name === "image.png" ? "Battle map.png" : picture.name, bytes)));
			return;
		}
		// Dragged from Obsidian's own list of files
		const link = /[?&]file=([^&\s]+)/.exec(data?.getData("text/plain") ?? "")?.[1];
		const file = link ? this.app.metadataCache.getFirstLinkpathDest(decodeURIComponent(link), "") : null;
		if (!file || !isPicture(file)) return;
		event.preventDefault();
		later(this.dm.openMap(file));
	}

	/** Puts a picture where this vault keeps its attachments, and opens it. */
	private async save(name: string, bytes: ArrayBuffer): Promise<void> {
		const path = await this.app.fileManager.getAvailablePathForAttachment(name);
		await this.dm.openMap(await this.app.vault.createBinary(path, bytes));
	}
}
