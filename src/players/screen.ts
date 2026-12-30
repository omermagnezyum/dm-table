/* The players' screen: a window of its own for a TV, a second monitor or a stream. */
import { ItemView, TFile, type WorkspaceLeaf } from "obsidian";
import type { Pictures } from "../draw/tokens";
import type { Diagonals } from "../geometry/measure";
import type DmTable from "../main";
import { drawPicture } from "../map/dm-board";
import type { FightView, MapView, PlayersView } from "../table/view";
import { playersView } from "../table/view";
import { Board } from "../tools/board";
import { later, redraw } from "../ui/dom";
import { keepAwake } from "./awake";

export const PLAYERS_SCREEN = "dm-table-vtt-players";

/** A map to look at. Nobody can move anything on it. */
class ScreenBoard extends Board {
	map: MapView | null = null;
	readonly color = "";
	private picture: ImageBitmap | null = null;
	private path = "";

	constructor(
		private readonly dm: DmTable,
		canvas: HTMLCanvasElement,
	) {
		super(canvas);
		this.rulers = dm.live.rulers;
	}

	get diagonals(): Diagonals {
		return this.dm.settings.diagonals;
	}

	get pictures(): Pictures {
		return this.dm.pictures.token;
	}

	show(view: PlayersView): void {
		this.map = view.map ?? null;
		if (view.map && view.path && view.path !== this.path) later(this.load(view.path));
		this.aim();
	}

	/** The part the DM picked, or the whole map. */
	aim(): void {
		if (this.map) this.camera.fit(this.map.frame ?? { x: 0, y: 0, ...this.size });
		this.redraw();
	}

	private async load(path: string): Promise<void> {
		this.path = path;
		this.picture = null;
		this.glide.clear();
		const file = this.dm.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) return;
		const picture = await this.dm.pictures.full(file);
		if (this.path !== path) return;
		this.picture = picture;
		this.redraw();
	}

	drawGround(ctx: CanvasRenderingContext2D): void {
		const map = this.dm.table.data.maps[this.path];
		if (map && this.picture) drawPicture(ctx, this.picture, map.grid, this.camera);
	}

	mayMove(): boolean {
		return false;
	}

	moveTokens(): void {}
	putArea(): void {}
	measure(): void {}
	point(): void {}
}

export class PlayersScreen extends ItemView {
	navigation = false;
	icon = "cast";
	private board!: ScreenBoard;
	private canvas!: HTMLCanvasElement;
	private picture!: HTMLImageElement;
	private faces!: HTMLElement;
	private turns!: HTMLElement;
	private letSleep: () => void = () => {};

	constructor(
		leaf: WorkspaceLeaf,
		private readonly dm: DmTable,
	) {
		super(leaf);
	}

	getViewType(): string {
		return PLAYERS_SCREEN;
	}

	getDisplayText(): string {
		return "Players' screen";
	}

	async onOpen(): Promise<void> {
		const { contentEl, dm } = this;
		contentEl.empty();
		contentEl.addClass("dm-table-screen");
		this.canvas = contentEl.createEl("canvas");
		this.picture = contentEl.createEl("img", { attr: { alt: "" } });
		this.faces = contentEl.createDiv({ cls: "dm-table-faces" });
		this.turns = contentEl.createDiv({ cls: "dm-table-now" });
		this.board = new ScreenBoard(dm, this.canvas);
		this.register(() => this.board.destroy());

		// A double click fills the whole screen
		this.registerDomEvent(contentEl, "dblclick", () => {
			const { doc } = contentEl;
			later(doc.fullscreenElement ? doc.exitFullscreen() : doc.documentElement.requestFullscreen());
		});
		// It's made in Obsidian's main window, and then moves to its own
		this.register(contentEl.onWindowMigrated((win) => this.settle(win)));
		const watcher = new ResizeObserver(() => {
			this.board.resize();
			this.board.aim();
		});
		watcher.observe(contentEl);
		this.register(() => watcher.disconnect());
		this.register(dm.table.listen(() => this.update()));
		this.register(dm.live.listen((news) => (news.kind === "ping" ? this.board.ping(news.at, news.color, news.name) : this.board.redraw())));
		this.registerInterval(window.setInterval(() => dm.table.data.fight?.clock && this.drawTurns(playersView(dm.table).fight), 250));
		this.update();
		dm.table.tell(); // the buttons elsewhere show whether this window is open
	}

	/** In a window of its own there's nothing but the picture. */
	private settle(win: Window): void {
		this.letSleep();
		this.letSleep = win === window ? () => {} : keepAwake(win);
		win.document.body.toggleClass("dm-table-screen-window", win !== window);
	}

	async onClose(): Promise<void> {
		this.letSleep();
		window.setTimeout(() => this.dm.table.tell());
	}

	private update(): void {
		const view = playersView(this.dm.table);
		// Hidden, but still there: a canvas that isn't has no size
		this.canvas.toggleVisibility(view.show === "map");
		this.picture.toggleVisibility(view.show === "picture");
		if (view.show === "picture" && view.path) {
			const address = this.address(view.path);
			if (this.picture.getAttribute("src") !== address) this.picture.src = address;
		}
		this.drawFaces(view.faces ?? []);
		this.board.show(view);
		this.drawTurns(view.fight);
	}

	private address(path: string): string {
		const file = this.dm.app.vault.getFileByPath(path);
		return file ? this.dm.app.vault.getResourcePath(file) : "";
	}

	/** People side by side. Only who's talking changes often, and that shouldn't load their pictures again. */
	private drawFaces(faces: { path: string; speaks: boolean }[]): void {
		redraw(this.faces, faces.map(({ path }) => path), () => {
			for (const { path } of faces) this.faces.createEl("img", { attr: { src: this.address(path), alt: "" } });
		});
		faces.forEach(({ speaks }, i) => this.faces.children[i]?.toggleClass("is-speaking", speaks));
	}

	/** Who's up, who's next, and who comes after that. */
	private drawTurns(fight: FightView | undefined): void {
		this.turns.toggle(!!fight?.turns.length);
		this.turns.empty();
		fight?.turns.forEach(({ name }, i) => {
			const turn = this.turns.createDiv({ cls: i ? "" : "is-now" });
			turn.createSpan({ text: ["Now", "Next", "Then"][i] });
			turn.createEl("b", { text: name });
		});
		if (!fight?.clock) return;
		const seconds = Math.ceil(fight.clock.left / 1000);
		const clock = this.turns.createDiv({ cls: "dm-table-now-clock", text: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` });
		clock.toggleClass("is-late", seconds <= 5);
	}
}
