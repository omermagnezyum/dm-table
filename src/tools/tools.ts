/* The tools that the DM and the players share. */
import { SHAPES } from "../geometry/areas";
import { clamp, corner, distance, middle } from "../geometry/measure";
import { label } from "../draw/tokens";
import { newId } from "../table/creatures";
import type { Area, AreaShape, Point } from "../table/types";
import type { TokenView } from "../table/view";
import type { Board, Press, Tool } from "./board";

/** Pixels the pointer may wander before a press becomes a drag. */
const SLACK = 5;

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The middle of a token. */
const center = (token: TokenView): Point => ({ x: token.x + Math.max(1, token.size) / 2, y: token.y + Math.max(1, token.size) / 2 });

/** Drags tokens. For the DM, a drag over empty ground picks several. */
export class MoveTool implements Tool {
	private start: Press | null = null;
	private from = new Map<string, Point>();
	private box: { from: Point; to: Point } | null = null;
	private hovered: TokenView | undefined;

	constructor(
		private board: Board,
		private options: { pickSeveral: boolean },
	) {}

	get cursor(): string {
		if (this.start && this.from.size) return "grabbing";
		return this.hovered && this.board.mayMove(this.hovered) ? "grab" : this.options.pickSeveral ? "default" : "grab";
	}

	down(press: Press): boolean {
		const { board } = this;
		const token = board.tokenAt(press.at);
		if (!token || !board.mayMove(token)) {
			if (token) board.refuse(token);
			if (!this.options.pickSeveral) return false;
			if (!press.event.shiftKey) this.pick([]);
			this.start = press;
			this.box = { from: press.at, to: press.at };
			return true;
		}
		if (press.event.shiftKey) this.pick(board.selection.has(token.id) ? this.others(token.id) : [...board.selection, token.id]);
		else if (!board.selection.has(token.id)) this.pick([token.id]);
		this.start = press;
		this.from.clear();
		for (const one of board.map?.tokens ?? []) if (board.selection.has(one.id)) this.from.set(one.id, board.placeOf(one));
		return true;
	}

	move(press: Press): void {
		const { board, start } = this;
		if (!start) {
			this.hovered = board.tokenAt(press.at);
			board.showCursor();
			return;
		}
		if (this.box) {
			this.box.to = press.at;
			return board.redraw();
		}
		if (!board.dragged.size && far(press.view, start.view) < SLACK) return;
		for (const [id, from] of this.from) board.dragged.set(id, { x: from.x + press.at.x - start.at.x, y: from.y + press.at.y - start.at.y });
		board.redraw();
	}

	up(press: Press): void {
		const { board, box, start } = this;
		if (box) {
			const left = Math.min(box.from.x, box.to.x);
			const top = Math.min(box.from.y, box.to.y);
			const inside = (board.map?.tokens ?? []).filter((token) => {
				const x = token.x + token.size / 2;
				const y = token.y + token.size / 2;
				return x >= left && y >= top && x <= Math.max(box.from.x, box.to.x) && y <= Math.max(box.from.y, box.to.y);
			});
			if (inside.length) this.pick([...board.selection, ...inside.map((token) => token.id)]);
		} else if (board.dragged.size) {
			const moves = Object.fromEntries(board.dragged);
			for (const [id, place] of board.dragged) board.glide.jump(id, place);
			board.dragged.clear();
			board.moveTokens(moves);
		} else if (start && !press.event.shiftKey && board.selection.size > 1) {
			const token = board.tokenAt(press.at);
			if (token) this.pick([token.id]);
		}
		this.clear();
	}

	cancel(): void {
		this.board.dragged.clear();
		this.clear();
	}

	draw(ctx: CanvasRenderingContext2D): void {
		const { board, box, start } = this;
		if (box && start) {
			const a = board.camera.toView(box.from);
			const b = board.camera.toView(box.to);
			ctx.fillStyle = "rgba(255, 255, 255, .12)";
			ctx.strokeStyle = "#fff";
			ctx.lineWidth = 1;
			ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
			ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
			return;
		}
		// How far whoever is being dragged has come
		const map = board.map;
		const [id, place] = [...board.dragged][0] ?? [];
		const from = id && this.from.get(id);
		const token = map?.tokens.find((one) => one.id === id);
		if (!map || !place || !from || !token) return;
		const half = Math.max(1, token.size) / 2;
		const feet = distance([from, { x: Math.round(place.x), y: Math.round(place.y) }], map.feetPerSquare, board.diagonals);
		const a = board.camera.toView({ x: from.x + half, y: from.y + half });
		const b = board.camera.toView({ x: place.x + half, y: place.y + half });
		ctx.save();
		ctx.setLineDash([7, 6]);
		ctx.lineWidth = 2;
		ctx.strokeStyle = "#fff";
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.stroke();
		ctx.restore();
		if (feet) label(ctx, `${feet} ft`, b.x, b.y - half * board.camera.zoom - 16, 15);
	}

	private pick(ids: string[]): void {
		const { selection } = this.board;
		selection.clear();
		for (const id of ids) selection.add(id);
		this.board.selected();
	}

	private others(id: string): string[] {
		return [...this.board.selection].filter((one) => one !== id);
	}

	private clear(): void {
		this.start = this.box = null;
		this.from.clear();
	}
}

/** Measures. One ruler at a time: drag it, or press once at each end. */
export class RulerTool implements Tool {
	readonly cursor = "crosshair";
	private from: Point | null = null;
	private pressed: Press | null = null;

	constructor(private board: Board) {}

	down(press: Press): boolean {
		this.pressed = press;
		if (this.from) this.show(press.at, false); // the second press, at the other end
		else {
			this.from = this.snap(press.at);
			this.board.measure(null, false);
		}
		return true;
	}

	move(press: Press): void {
		if (this.from) this.show(press.at, false);
	}

	up(press: Press): void {
		if (!this.from || !this.pressed) return;
		const dragged = far(press.view, this.pressed.view) > SLACK;
		const second = far(this.snap(this.pressed.at), this.from) > 0;
		this.pressed = null;
		if (!dragged && !second) return; // the first of two presses
		this.show(press.at, true);
		this.from = null;
	}

	cancel(): void {
		this.from = this.pressed = null;
		this.board.measure(null, true);
	}

	private show(to: Point, finished: boolean): void {
		const line = [this.from!, this.snap(to)];
		this.board.measure(far(line[0]!, line[1]!) ? line : null, finished);
	}

	/** From the middle of a token, or of a square. */
	private snap(at: Point): Point {
		const token = this.board.tokenAt(at);
		return token ? center(token) : middle(at);
	}
}

/** Puts down the area of a spell: press where it starts, and drag to size it or to aim it. */
export class AreaTool implements Tool {
	readonly cursor = "crosshair";
	shape: AreaShape = "circle";
	/** The size of each shape, in feet, as it was last used. */
	readonly feet: Record<AreaShape, number> = { circle: SHAPES.circle.feet, cone: SHAPES.cone.feet, line: SHAPES.line.feet, square: SHAPES.square.feet };
	private pressed: Press | null = null;
	/** Whoever casts it, if it starts at somebody. */
	private caster: TokenView | undefined;

	constructor(private board: Board) {}

	down(press: Press): boolean {
		const { shape } = this;
		this.pressed = press;
		this.caster = shape === "square" ? undefined : this.board.tokenAt(press.at);
		const start = this.caster ? center(this.caster) : shape === "square" ? { x: Math.floor(press.at.x), y: Math.floor(press.at.y) } : corner(press.at);
		const draft: Area = { id: newId(), shape, feet: this.feet[shape], angle: 0, color: this.board.color, ...start };
		if (this.caster && shape === "circle") draft.on = this.caster.id;
		this.board.draft = draft;
		if (shape === "cone" || shape === "line") this.aim(draft, 0);
		this.board.redraw();
		return true;
	}

	move(press: Press): void {
		const { draft, map } = this.board;
		if (!this.pressed || !draft || !map || far(press.view, this.pressed.view) < SLACK) return;
		if (draft.shape === "cone" || draft.shape === "line") {
			const from = this.caster ? center(this.caster) : draft;
			this.aim(draft, Math.atan2(press.at.y - from.y, press.at.x - from.x));
		} else {
			const x = press.at.x - draft.x;
			const y = press.at.y - draft.y;
			const body = this.caster ? Math.max(1, this.caster.size) / 2 : 0;
			const squares = draft.shape === "circle" ? Math.hypot(x, y) - body : Math.max(x, y) + 0.5;
			draft.feet = this.feet[draft.shape] = clamp(Math.round(squares), 1, 30) * map.feetPerSquare;
		}
		this.board.redraw();
	}

	up(): void {
		const { draft } = this.board;
		this.cancel();
		if (draft) this.board.putArea(draft);
	}

	cancel(): void {
		this.pressed = null;
		this.board.draft = null;
	}

	/** Turns a cone or a line, in steps of 15 degrees. It starts at the edge of whoever casts it. */
	private aim(draft: Area, angle: number): void {
		const step = Math.PI / 12;
		draft.angle = Math.round(angle / step) * step;
		if (!this.caster) return;
		const from = center(this.caster);
		const across = Math.cos(draft.angle);
		const down = Math.sin(draft.angle);
		const edge = Math.max(1, this.caster.size) / 2 / Math.max(Math.abs(across), Math.abs(down));
		draft.x = from.x + across * edge;
		draft.y = from.y + down * edge;
	}
}

/** Shows everybody a spot. */
export class PointTool implements Tool {
	readonly cursor = "crosshair";

	constructor(private board: Board) {}

	down(press: Press): boolean {
		this.board.point(press.at);
		return true;
	}

	move(): void {}
	up(): void {}
	cancel(): void {}
}
