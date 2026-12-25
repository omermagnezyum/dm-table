/* Drawing the tokens. */
import { CONDITIONS } from "../table/creatures";
import type { Point } from "../table/types";
import type { TokenView } from "../table/view";
import type { Camera } from "./camera";

export type Pictures = (path: string) => CanvasImageSource | null;

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const FULL = Math.PI * 2;

/** One token, with its top left corner at `at` (in squares). */
export function drawToken(ctx: CanvasRenderingContext2D, token: TokenView, at: Point, camera: Camera, pictures: Pictures): void {
	const side = Math.max(1, token.size) * camera.zoom;
	const corner = camera.toView(at);
	const x = corner.x + side / 2;
	const y = corner.y + side / 2;
	const radius = (token.size < 1 ? 0.3 : 0.44) * side;
	const ring = Math.max(2, radius * 0.11);
	ctx.save();
	ctx.globalAlpha *= token.hidden ? 0.5 : token.down ? 0.4 : 1;

	if (token.up) glow(ctx, x, y, radius + ring);

	ctx.beginPath();
	ctx.arc(x, y, radius, 0, FULL);
	ctx.fillStyle = "#1d1b1a";
	ctx.shadowColor = "rgba(0, 0, 0, .55)";
	ctx.shadowBlur = radius * 0.3;
	ctx.shadowOffsetY = radius * 0.08;
	ctx.fill();
	ctx.shadowColor = "transparent";

	const picture = token.picture ? pictures(token.picture) : null;
	if (picture) drawRound(ctx, picture, x, y, radius);
	else {
		ctx.fillStyle = token.color;
		ctx.globalAlpha *= 0.28;
		ctx.fill();
		ctx.globalAlpha /= 0.28;
		write(ctx, token.letters, x, y, radius * 0.82, "#fff");
	}

	ctx.beginPath();
	ctx.arc(x, y, radius, 0, FULL);
	ctx.lineWidth = ring;
	ctx.strokeStyle = token.color;
	if (token.hidden) ctx.setLineDash([ring * 2, ring * 1.6]);
	ctx.stroke();
	ctx.setLineDash([]);

	if (token.health !== undefined && token.health < 1) drawHealth(ctx, token.health, x, y, radius);
	if (token.down) cross(ctx, x, y, radius);
	if (token.number) badge(ctx, String(token.number), x + radius * 0.72, y + radius * 0.72, Math.max(7, radius * 0.36), token.color);
	drawConditions(ctx, token.conditions, x, y, radius);
	ctx.restore();
}

/** A name under a token. Drawn after all the tokens, so no name is covered. */
export function drawName(ctx: CanvasRenderingContext2D, name: string, token: TokenView, at: Point, camera: Camera): void {
	if (camera.zoom < 26) return;
	const side = Math.max(1, token.size) * camera.zoom;
	const corner = camera.toView(at);
	label(ctx, name, corner.x + side / 2, corner.y + side * 0.98, Math.min(14, Math.max(10, camera.zoom * 0.22)));
}

/** Words on a dark plate, with their middle at (x, y). */
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = "#fff"): void {
	ctx.save();
	ctx.font = `600 ${size}px ${FONT}`;
	const width = ctx.measureText(text).width + size;
	const height = size * 1.5;
	ctx.fillStyle = "rgba(20, 18, 17, .82)";
	ctx.beginPath();
	ctx.roundRect(x - width / 2, y - height / 2, width, height, size * 0.4);
	ctx.fill();
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = color;
	ctx.fillText(text, x, y + size * 0.05);
	ctx.restore();
}

/** Fills a circle with a picture. Tall pictures are mostly portraits, so those keep their upper part. */
function drawRound(ctx: CanvasRenderingContext2D, picture: CanvasImageSource, x: number, y: number, radius: number): void {
	const { width, height } = picture as { width: number; height: number };
	const side = Math.min(width, height);
	ctx.save();
	ctx.clip();
	ctx.drawImage(picture, (width - side) / 2, (height - side) * 0.15, side, side, x - radius, y - radius, radius * 2, radius * 2);
	ctx.restore();
}

function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string): void {
	ctx.font = `700 ${size}px ${FONT}`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = color;
	ctx.fillText(text, x, y + size * 0.05);
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
	ctx.save();
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, FULL);
	ctx.shadowColor = "#ffe27a";
	ctx.shadowBlur = radius * 0.55;
	ctx.lineWidth = Math.max(3, radius * 0.12);
	ctx.strokeStyle = "#ffe27a";
	ctx.stroke();
	ctx.stroke();
	ctx.restore();
}

function badge(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, radius: number, color: string): void {
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, FULL);
	ctx.fillStyle = "#1d1b1a";
	ctx.fill();
	ctx.lineWidth = Math.max(1, radius * 0.16);
	ctx.strokeStyle = color;
	ctx.stroke();
	write(ctx, text, x, y, radius * 1.25, "#fff");
}

/** How much life is left, as an arc along the bottom. */
function drawHealth(ctx: CanvasRenderingContext2D, health: number, x: number, y: number, radius: number): void {
	const from = Math.PI * 0.8;
	const to = Math.PI * 0.2;
	ctx.lineWidth = Math.max(3, radius * 0.15);
	ctx.lineCap = "round";
	for (const [part, color] of [[1, "rgba(0, 0, 0, .7)"], [health, health > 0.5 ? "#5ad17a" : health > 0.25 ? "#ffb347" : "#ff5a4f"]] as const) {
		if (!part) continue;
		ctx.beginPath();
		ctx.arc(x, y, radius * 0.86, from, from + (to - from) * part, true);
		ctx.strokeStyle = color;
		ctx.stroke();
	}
	ctx.lineCap = "butt";
}

function cross(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
	const r = radius * 0.62;
	ctx.lineWidth = Math.max(3, radius * 0.16);
	ctx.strokeStyle = "#ff5a4f";
	ctx.beginPath();
	ctx.moveTo(x - r, y - r);
	ctx.lineTo(x + r, y + r);
	ctx.moveTo(x + r, y - r);
	ctx.lineTo(x - r, y + r);
	ctx.stroke();
}

/** Signs along the top, from the left. What doesn't fit becomes a number. */
function drawConditions(ctx: CanvasRenderingContext2D, conditions: string[], x: number, y: number, radius: number): void {
	const most = 4;
	const shown = conditions.length > most ? conditions.slice(0, most - 1) : conditions;
	const signs = shown.map((name) => CONDITIONS[name] ?? name.slice(0, 2));
	if (shown.length < conditions.length) signs.push(`+${conditions.length - shown.length}`);
	const size = Math.max(9, radius * 0.34);
	signs.forEach((sign, i) => {
		const angle = Math.PI * (1.14 + i * 0.2);
		const cx = x + Math.cos(angle) * radius;
		const cy = y + Math.sin(angle) * radius;
		ctx.beginPath();
		ctx.arc(cx, cy, size, 0, FULL);
		ctx.fillStyle = "rgba(20, 18, 17, .9)";
		ctx.fill();
		write(ctx, sign, cx, cy, size * 1.15, "#fff");
	});
}
