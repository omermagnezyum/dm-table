/* Rulers, areas and pings: what people draw on the map while they play. */
import { corners, radius, squaresIn, type Laid } from "../geometry/areas";
import { distance, type Diagonals } from "../geometry/measure";
import type { Point } from "../table/types";
import type { MapView } from "../table/view";
import type { Camera } from "./camera";
import { label } from "./tokens";

const FULL = Math.PI * 2;

/** A line somebody measures. */
export interface Ruler {
	line: Point[];
	color: string;
}

/** Somebody pointing at a spot. */
export interface Ping extends Point {
	color: string;
	who?: string;
	/** When it started: performance.now(). */
	start: number;
}

/** How long a ping stays, in milliseconds. */
export const PING_LASTS = 2600;

export function drawGrid(ctx: CanvasRenderingContext2D, map: MapView, camera: Camera): void {
	const { zoom } = camera;
	if (zoom < 7) return;
	const start = camera.toView({ x: 0, y: 0 });
	ctx.save();
	ctx.strokeStyle = "rgba(0, 0, 0, .3)";
	ctx.lineWidth = Math.max(1, zoom * 0.016);
	ctx.beginPath();
	for (let x = 0; x <= map.columns; x++) {
		ctx.moveTo(start.x + x * zoom, start.y);
		ctx.lineTo(start.x + x * zoom, start.y + map.rows * zoom);
	}
	for (let y = 0; y <= map.rows; y++) {
		ctx.moveTo(start.x, start.y + y * zoom);
		ctx.lineTo(start.x + map.columns * zoom, start.y + y * zoom);
	}
	ctx.stroke();
	ctx.restore();
}

export function drawArea(ctx: CanvasRenderingContext2D, area: Laid, map: MapView, camera: Camera, withSize = false): void {
	const { zoom } = camera;
	ctx.save();
	ctx.fillStyle = area.color;
	ctx.globalAlpha = 0.28;
	for (const square of squaresIn(area, map.columns, map.rows, map.feetPerSquare)) {
		const p = camera.toView(square);
		ctx.fillRect(p.x + 1, p.y + 1, zoom - 2, zoom - 2);
	}
	ctx.globalAlpha = 1;
	const center = camera.toView(area);
	const round = radius(area, map.feetPerSquare) * zoom;
	const outline = corners(area, map.feetPerSquare).map((p) => camera.toView(p));
	ctx.beginPath();
	if (area.shape === "circle") ctx.arc(center.x, center.y, round, 0, FULL);
	else for (const p of outline) ctx.lineTo(p.x, p.y);
	ctx.closePath();
	ctx.lineJoin = "round";
	stroke(ctx, area.color, Math.max(2, zoom * 0.06));
	if (withSize) {
		const top = area.shape === "circle" ? center.y - round : Math.min(...outline.map((p) => p.y));
		const x = area.shape === "circle" ? center.x : outline.reduce((sum, p) => sum + p.x, 0) / outline.length;
		label(ctx, `${area.feet} ft`, x, top - 14, 13);
	}
	ctx.restore();
}

export function drawRuler(ctx: CanvasRenderingContext2D, ruler: Ruler, map: MapView, camera: Camera, diagonals: Diagonals): void {
	const line = ruler.line.map((p) => camera.toView(p));
	const last = line[line.length - 1];
	if (!last || line.length < 2) return;
	ctx.save();
	ctx.lineCap = "round";
	ctx.beginPath();
	for (const p of line) ctx.lineTo(p.x, p.y);
	stroke(ctx, ruler.color, 4);
	for (const p of line) {
		ctx.beginPath();
		ctx.arc(p.x, p.y, 6, 0, FULL);
		ctx.fillStyle = "#1d1b1a";
		ctx.fill();
		stroke(ctx, ruler.color, 3);
	}
	label(ctx, `${distance(ruler.line, map.feetPerSquare, diagonals)} ft`, last.x, last.y - 26, 16);
	ctx.restore();
}

export function drawPing(ctx: CanvasRenderingContext2D, ping: Ping, camera: Camera, now: number): void {
	const age = (now - ping.start) / PING_LASTS;
	if (age < 0 || age > 1) return;
	const p = camera.toView(ping);
	const size = Math.max(26, camera.zoom * 0.8);
	ctx.save();
	ctx.globalAlpha = age > 0.75 ? (1 - age) * 4 : 1;
	for (const delay of [0, 0.5]) {
		const t = (age * 3 + delay) % 1;
		ctx.beginPath();
		ctx.arc(p.x, p.y, size * t, 0, FULL);
		ctx.lineWidth = 3;
		ctx.strokeStyle = ping.color;
		ctx.globalAlpha *= 1 - t * 0.7;
		ctx.stroke();
	}
	ctx.beginPath();
	ctx.arc(p.x, p.y, 5, 0, FULL);
	ctx.fillStyle = ping.color;
	ctx.fill();
	if (ping.who) label(ctx, ping.who, p.x, p.y - 22, 13);
	ctx.restore();
}

/** A line that shows on light and on dark ground. */
function stroke(ctx: CanvasRenderingContext2D, color: string, width: number): void {
	ctx.lineWidth = width * 2;
	ctx.strokeStyle = "rgba(0, 0, 0, .5)";
	ctx.stroke();
	ctx.lineWidth = width;
	ctx.strokeStyle = color;
	ctx.stroke();
}
