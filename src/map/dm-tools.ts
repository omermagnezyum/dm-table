/* Tools that only the DM has: the fog, and lining up the squares. */
import { clamp } from "../geometry/measure";
import { label } from "../draw/tokens";
import type { Box, Point } from "../table/types";
import type { Board, Press, Tool } from "../tools/board";

/** Drags a box over the map, and gives it to `done`. */
class BoxTool implements Tool {
	readonly cursor = "crosshair";
	protected from: Point | null = null;
	protected to: Point | null = null;

	constructor(
		protected board: Board,
		private done: (box: Box) => void,
	) {}

	down(press: Press): boolean {
		this.from = this.to = press.at;
		return true;
	}

	move(press: Press): void {
		if (!this.from) return;
		this.to = press.at;
		this.board.redraw();
	}

	up(press: Press): void {
		this.to = press.at;
		const box = this.box();
		this.cancel();
		if (box) this.done(box);
	}

	cancel(): void {
		this.from = this.to = null;
	}

	protected box(): Box | null {
		const { from, to } = this;
		if (!from || !to) return null;
		return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
	}

	draw(ctx: CanvasRenderingContext2D): void {
		const box = this.box();
		if (!box) return;
		const { camera } = this.board;
		const p = camera.toView(box);
		ctx.save();
		ctx.fillStyle = "rgba(255, 255, 255, .15)";
		ctx.fillRect(p.x, p.y, box.width * camera.zoom, box.height * camera.zoom);
		ctx.lineWidth = 2;
		ctx.strokeStyle = "#fff";
		ctx.strokeRect(p.x, p.y, box.width * camera.zoom, box.height * camera.zoom);
		this.lines(ctx, p, box.width * camera.zoom, box.height * camera.zoom);
		ctx.restore();
	}

	protected lines(_ctx: CanvasRenderingContext2D, _corner: Point, _width: number, _height: number): void {}
}

/** Opens or covers whole squares. */
export class FogTool extends BoxTool {
	protected box(): Box | null {
		const box = super.box();
		if (!box) return null;
		const x = Math.floor(box.x);
		const y = Math.floor(box.y);
		return { x, y, width: Math.floor(box.x + box.width) - x + 1, height: Math.floor(box.y + box.height) - y + 1 };
	}
}

/** The DM draws a box over this many squares of the map, and the grid follows. */
export const GRID_BOX = 3;

export class GridTool extends BoxTool {
	protected box(): Box | null {
		const box = super.box();
		if (!box || !this.from || !this.to) return box;
		// Squares are square
		const side = clamp(Math.max(box.width, box.height), 0.1, 500);
		return { x: this.to.x < this.from.x ? this.from.x - side : this.from.x, y: this.to.y < this.from.y ? this.from.y - side : this.from.y, width: side, height: side };
	}

	protected lines(ctx: CanvasRenderingContext2D, corner: Point, width: number, height: number): void {
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let i = 1; i < GRID_BOX; i++) {
			ctx.moveTo(corner.x + (width * i) / GRID_BOX, corner.y);
			ctx.lineTo(corner.x + (width * i) / GRID_BOX, corner.y + height);
			ctx.moveTo(corner.x, corner.y + (height * i) / GRID_BOX);
			ctx.lineTo(corner.x + width, corner.y + (height * i) / GRID_BOX);
		}
		ctx.stroke();
		label(ctx, `${GRID_BOX} × ${GRID_BOX} squares`, corner.x + width / 2, corner.y - 16, 13);
	}
}
