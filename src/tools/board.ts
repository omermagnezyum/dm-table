/*
 * A map you can use: it draws the map, moves the view, and hands the pointer to the tool that's picked.
 * The DM's map tab, the players' screen and the players' page each have one, and differ in what they do with the results.
 */
import { Camera } from "../draw/camera";
import { Glide } from "../draw/glide";
import { drawArea, drawGrid, drawPing, drawRuler, PING_LASTS, type Ping, type Ruler } from "../draw/marks";
import { Shade } from "../draw/shade";
import { drawName, drawToken, type Pictures } from "../draw/tokens";
import type { Laid } from "../geometry/areas";
import type { Diagonals } from "../geometry/measure";
import type { Area, Point } from "../table/types";
import type { MapView, TokenView } from "../table/view";

/** The pointer on the map. */
export interface Press {
	/** In squares. */
	at: Point;
	/** In pixels, from the top left corner of the view. */
	view: Point;
	event: PointerEvent;
}

export interface Tool {
	/** Starts something. Gives back false to move the view instead. */
	down(press: Press): boolean;
	move(press: Press): void;
	up(press: Press): void;
	/** Stops halfway, as if nothing happened. */
	cancel(): void;
	draw?(ctx: CanvasRenderingContext2D): void;
	readonly cursor: string;
}

/** How close to the edge a dragged token takes the view along, in pixels. */
const EDGE = 28;

export abstract class Board {
	readonly camera = new Camera();
	readonly glide = new Glide();
	/** The tokens that are picked. */
	readonly selection = new Set<string>();
	/** Tokens that somebody is dragging right now, and where they are. */
	readonly dragged = new Map<string, Point>();
	/** Everybody's rulers, by who holds them. */
	rulers = new Map<string, Ruler>();
	pings: Ping[] = [];
	/** The area somebody is placing right now. */
	draft: Area | null = null;
	/** What the fog hides is black for the players. The DM still sees something. */
	protected fogStrength = 1;

	private readonly ctx: CanvasRenderingContext2D;
	private readonly shade: Shade;
	private readonly stopped = new AbortController();
	private readonly fingers = new Map<number, Point>();
	private panning = false;
	private using = false;
	/** Where the right button went down, until it moves. */
	private rightClick: Point | null = null;
	private frame = 0;
	private edgeTimer = 0;
	/** The whole map is in view, and stays that way when the tab gets another size. */
	private fitted = true;

	constructor(
		readonly canvas: HTMLCanvasElement,
		public tool: Tool | null = null,
	) {
		this.ctx = canvas.getContext("2d")!;
		this.shade = new Shade((width, height) => Object.assign(canvas.ownerDocument.createElement("canvas"), { width, height }));
		const { signal } = this.stopped;
		canvas.addEventListener("pointerdown", (event) => this.onDown(event), { signal });
		canvas.addEventListener("pointermove", (event) => this.onMove(event), { signal });
		canvas.addEventListener("pointerup", (event) => this.onUp(event, false), { signal });
		canvas.addEventListener("pointercancel", (event) => this.onUp(event, true), { signal });
		canvas.addEventListener("wheel", (event) => this.onWheel(event), { signal, passive: false });
		canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
	}

	/* What each map does its own way */

	abstract readonly map: MapView | null;
	abstract readonly diagonals: Diagonals;
	/** The color of this person's ruler, areas and pings. */
	abstract readonly color: string;
	abstract drawGround(ctx: CanvasRenderingContext2D): void;
	abstract readonly pictures: Pictures;
	abstract mayMove(token: TokenView): boolean;
	/** Tokens were dragged here. */
	abstract moveTokens(moves: Record<string, Point>): void;
	abstract putArea(area: Area): void;
	/** Shows a ruler, or takes it away. `finished` means that nobody is dragging it any more. */
	abstract measure(line: Point[] | null, finished: boolean): void;
	abstract point(at: Point): void;
	/** The selection changed. */
	selected(): void {}
	/** Somebody wants to drag a token that they can't move. */
	refuse(_token: TokenView): void {}
	/** A click with the right button. */
	protected context(_press: Press): void {}

	/* The view */

	get win(): Window & typeof globalThis {
		return this.canvas.ownerDocument.defaultView ?? window;
	}

	get size(): { width: number; height: number } {
		return { width: this.map?.columns ?? 1, height: this.map?.rows ?? 1 };
	}

	/** Fits the canvas to the space it has. */
	resize(): void {
		const { clientWidth, clientHeight } = this.canvas;
		if (!clientWidth || !clientHeight) return;
		const ratio = this.win.devicePixelRatio || 1;
		this.canvas.width = Math.round(clientWidth * ratio);
		this.canvas.height = Math.round(clientHeight * ratio);
		Object.assign(this.camera, { width: clientWidth, height: clientHeight });
		if (this.fitted) this.showAll();
		this.redraw();
	}

	/** Shows the whole map. */
	showAll(margin = 12): void {
		this.fitted = true;
		this.camera.fit({ x: 0, y: 0, ...this.size }, margin);
		this.redraw();
	}

	/** Puts a spot in the middle, with this many pixels per square. */
	lookAt(spot: Point, zoom: number): void {
		this.fitted = false;
		this.camera.zoom = zoom;
		this.camera.center(spot);
		this.redraw();
	}

	zoom(by: number, at: Point = { x: this.camera.width / 2, y: this.camera.height / 2 }): void {
		this.fitted = false;
		this.camera.zoomAt(by, at, this.size);
		this.redraw();
	}

	destroy(): void {
		this.stopped.abort();
		this.win.cancelAnimationFrame(this.frame);
		this.win.clearInterval(this.edgeTimer);
	}

	/* Tokens */

	/** Where a token is drawn at this moment. */
	placeOf(token: TokenView, now = performance.now()): Point {
		return this.dragged.get(token.id) ?? this.glide.at(token.id, token, now);
	}

	tokenAt(p: Point): TokenView | undefined {
		// The last one drawn is on top
		return [...this.sorted()].reverse().find((token) => {
			const side = Math.max(1, token.size);
			const { x, y } = this.placeOf(token);
			return Math.hypot(p.x - x - side / 2, p.y - y - side / 2) <= side / 2;
		});
	}

	/** Big ones first, and whoever is picked last. */
	private sorted(): TokenView[] {
		const front = (token: TokenView) => (this.selection.has(token.id) ? 2 : token.down ? 0 : 1);
		return [...(this.map?.tokens ?? [])].sort((a, b) => front(a) - front(b) || b.size - a.size);
	}

	/* Drawing */

	redraw(): void {
		if (!this.frame) this.frame = this.win.requestAnimationFrame((now) => this.paint(now));
	}

	private paint(now: number): void {
		this.frame = 0;
		const { ctx, camera, map } = this;
		const ratio = this.canvas.width / Math.max(1, camera.width);
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, camera.width, camera.height);
		if (!map) return;
		ctx.imageSmoothingQuality = "high";
		this.drawGround(ctx);
		if (map.showGrid) drawGrid(ctx, map, camera);
		for (const area of map.areas) drawArea(ctx, this.lay(area, now), map, camera);
		if (this.draft) drawArea(ctx, this.lay(this.draft, now), map, camera, true);
		if (map.known) this.drawFog(ctx, map, map.known);
		const tokens = this.sorted();
		for (const token of tokens) {
			const place = this.placeOf(token, now);
			if (this.selection.has(token.id)) this.drawPicked(ctx, token, place);
			drawToken(ctx, token, place, camera, this.pictures);
		}
		for (const token of tokens) if (token.name && this.showsName(token)) drawName(ctx, token.name, token, this.placeOf(token, now), camera);
		for (const ruler of this.rulers.values()) drawRuler(ctx, ruler, map, camera, this.diagonals);
		this.pings = this.pings.filter((ping) => now - ping.start < PING_LASTS);
		for (const ping of this.pings) drawPing(ctx, ping, camera, now);
		this.tool?.draw?.(ctx);
		if (this.pings.length || this.glide.moving(now)) this.redraw();
	}

	/** Where an area lies at this moment. One around a creature moves along with it. */
	lay(area: Area, now = performance.now()): Laid {
		const token = area.on ? this.map?.tokens.find((one) => one.id === area.on) : undefined;
		if (!token) return area;
		const { x, y } = this.placeOf(token, now);
		const body = Math.max(1, token.size) / 2;
		return { ...area, x: x + body, y: y + body, body };
	}

	/** Characters always have their name. */
	protected showsName(token: TokenView): boolean {
		return token.side === "party";
	}

	private drawFog(ctx: CanvasRenderingContext2D, map: MapView, known: Uint8Array): void {
		const corner = this.camera.toView({ x: 0, y: 0 });
		ctx.save();
		ctx.globalAlpha = this.fogStrength;
		ctx.imageSmoothingEnabled = true;
		ctx.drawImage(this.shade.picture(known, map.columns, map.rows), corner.x, corner.y, map.columns * this.camera.zoom, map.rows * this.camera.zoom);
		ctx.restore();
	}

	private drawPicked(ctx: CanvasRenderingContext2D, token: TokenView, place: Point): void {
		const side = Math.max(1, token.size) * this.camera.zoom;
		const corner = this.camera.toView(place);
		ctx.save();
		ctx.beginPath();
		ctx.roundRect(corner.x + 1, corner.y + 1, side - 2, side - 2, side * 0.12);
		ctx.fillStyle = "rgba(255, 255, 255, .14)";
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = "#fff";
		ctx.stroke();
		ctx.restore();
	}

	/** Somebody points at a spot. */
	ping(at: Point, color: string, who?: string): void {
		this.pings.push({ ...at, color, who, start: performance.now() });
		this.redraw();
	}

	/* The pointer */

	private press(event: PointerEvent): Press {
		const box = this.canvas.getBoundingClientRect();
		const view = { x: event.clientX - box.left, y: event.clientY - box.top };
		return { at: this.camera.toMap(view), view, event };
	}

	private onDown(event: PointerEvent): void {
		if (!this.map) return;
		const press = this.press(event);
		this.canvas.setPointerCapture(event.pointerId);
		this.fingers.set(event.pointerId, press.view);
		if (this.fingers.size === 2) {
			// A second finger: they want to move the view, not the token
			this.stopTool();
			this.panning = true;
			return;
		}
		const left = event.button === 0 && !event.ctrlKey;
		this.rightClick = left || event.button === 1 ? null : press.view;
		this.using = left && !!this.tool?.down(press);
		this.panning = !this.using;
		this.showCursor();
		this.redraw();
	}

	private onMove(event: PointerEvent): void {
		const press = this.press(event);
		const before = this.fingers.get(event.pointerId);
		if (this.rightClick && Math.hypot(press.view.x - this.rightClick.x, press.view.y - this.rightClick.y) > 4) this.rightClick = null;
		if (this.panning && before && !this.rightClick) {
			const other = [...this.fingers].find(([id]) => id !== event.pointerId)?.[1];
			if (other) {
				const spread = Math.hypot(press.view.x - other.x, press.view.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
				this.zoom(spread, { x: (press.view.x + other.x) / 2, y: (press.view.y + other.y) / 2 });
			}
			this.fitted = false;
			const share = other ? 0.5 : 1;
			this.camera.pan((press.view.x - before.x) * share, (press.view.y - before.y) * share, this.size);
			this.fingers.set(event.pointerId, press.view);
			this.redraw();
			return;
		}
		if (before) this.fingers.set(event.pointerId, press.view);
		this.tool?.move(press);
		if (this.using) this.followEdge(press);
	}

	private onUp(event: PointerEvent, cancelled: boolean): void {
		if (!this.fingers.delete(event.pointerId)) return;
		this.win.clearInterval(this.edgeTimer);
		if (this.using) {
			this.using = false;
			if (cancelled) this.tool?.cancel();
			else this.tool?.up(this.press(event));
		}
		if (!this.fingers.size) this.panning = false;
		this.showCursor();
		this.redraw();
		if (this.rightClick && !cancelled) this.context(this.press(event));
		this.rightClick = null;
	}

	private onWheel(event: WheelEvent): void {
		event.preventDefault();
		const box = this.canvas.getBoundingClientRect();
		// A mouse wheel moves in big steps, a touchpad in many small ones
		const by = Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * (event.ctrlKey ? 0.01 : 0.0018));
		this.zoom(by, { x: event.clientX - box.left, y: event.clientY - box.top });
	}

	/** Stops whatever the tool is doing. */
	stopTool(): void {
		if (this.using) this.tool?.cancel();
		this.using = false;
		this.redraw();
	}

	get busy(): boolean {
		return this.using;
	}

	showCursor(): void {
		this.canvas.style.cursor = this.panning && !this.using ? "grabbing" : (this.tool?.cursor ?? "grab");
	}

	/** While something is dragged at the edge of the view, the view moves along. */
	private followEdge(press: Press): void {
		this.win.clearInterval(this.edgeTimer);
		const { x, y } = press.view;
		const dx = x < EDGE ? 1 : x > this.camera.width - EDGE ? -1 : 0;
		const dy = y < EDGE ? 1 : y > this.camera.height - EDGE ? -1 : 0;
		if (!dx && !dy) return;
		this.edgeTimer = this.win.setInterval(() => {
			this.fitted = false;
			this.camera.pan(dx * 5, dy * 5, this.size);
			this.tool?.move({ ...press, at: this.camera.toMap(press.view) });
			this.redraw();
		}, 16);
	}
}
