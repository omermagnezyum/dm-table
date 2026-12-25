/* The DM's map: they see everything, and can move everybody. */
import { TFile } from "obsidian";
import type { Pictures } from "../draw/tokens";
import type { Diagonals } from "../geometry/measure";
import type DmTable from "../main";
import type { Area, Point } from "../table/types";
import { dmView, type MapView, type TokenView } from "../table/view";
import { Board, type Press } from "../tools/board";
import { later } from "../ui/dom";
import { mapMenu } from "./menus";

export class DmBoard extends Board {
	map: MapView | null = null;
	readonly color = "#ffb347";
	/** Called when the selection changes. */
	onSelect: () => void = () => {};
	private picture: ImageBitmap | null = null;
	/** The path of the map that's in view. */
	private shown = "";

	constructor(
		private readonly dm: DmTable,
		canvas: HTMLCanvasElement,
	) {
		super(canvas);
		this.fogStrength = 0.6;
		this.rulers = dm.live.rulers;
	}

	get pictures(): Pictures {
		return this.dm.pictures.token;
	}

	get diagonals(): Diagonals {
		return this.dm.settings.diagonals;
	}

	/** The table changed. */
	update(): void {
		const { map } = this.dm.table;
		this.map = map ? dmView(this.dm.table, map) : null;
		for (const id of this.selection) if (!this.map?.tokens.some((token) => token.id === id)) this.selection.delete(id);
		if (map && map.path !== this.shown) this.open(map.path);
		if (!map) this.shown = "";
		this.redraw();
	}

	private open(path: string): void {
		this.shown = path;
		this.picture = null;
		this.selection.clear();
		this.glide.clear();
		this.showAll();
		const file = this.dm.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) return;
		const load = async () => {
			const picture = await this.dm.pictures.full(file);
			if (this.shown !== path) return;
			this.picture = picture;
			this.redraw();
		};
		later(load());
	}

	drawGround(ctx: CanvasRenderingContext2D): void {
		const map = this.dm.table.map;
		if (map && this.picture) drawPicture(ctx, this.picture, map.grid, this.camera);
	}

	mayMove(): boolean {
		return true;
	}

	moveTokens(moves: Record<string, Point>): void {
		const { table } = this.dm;
		const { map } = table;
		if (map) table.change(() => table.move(map, moves));
	}

	putArea(area: Area): void {
		this.dm.table.change(() => this.dm.table.map?.areas.push(area));
	}

	measure(line: Point[] | null, finished: boolean): void {
		this.dm.live.measure("dm", line && { line, color: this.color }, finished);
	}

	point(at: Point): void {
		this.dm.live.ping("dm", at, this.color);
	}

	selected(): void {
		this.onSelect();
	}

	/** A monster has its name when it's the one that's picked. */
	protected showsName(token: TokenView): boolean {
		return super.showsName(token) || (this.selection.size === 1 && this.selection.has(token.id));
	}

	protected context({ at, event }: Press): void {
		const token = this.tokenAt(at);
		if (token && !this.selection.has(token.id)) {
			this.selection.clear();
			this.selection.add(token.id);
			this.selected();
			this.redraw();
		}
		mapMenu(this.dm, this, at, token ? [...this.selection] : []).showAtMouseEvent(event);
	}
}

/** Draws the picture of a map where its squares are. */
export function drawPicture(ctx: CanvasRenderingContext2D, picture: ImageBitmap, grid: { size: number; x: number; y: number }, camera: Board["camera"]): void {
	const scale = camera.zoom / grid.size;
	const corner = camera.toView({ x: -grid.x / grid.size, y: -grid.y / grid.size });
	ctx.drawImage(picture, corner.x, corner.y, picture.width * scale, picture.height * scale);
}
