/* Where a token comes down. */
import type { Box, Point } from "../table/types";
import { clamp } from "./measure";

/**
 * The free place nearest to where a token was let go.
 * `x` and `y` are its top left corner, `taken` is everybody who's in the way.
 */
export function landing(x: number, y: number, size: number, taken: Box[], columns: number, rows: number): Point {
	const side = Math.max(1, size); // even a Tiny creature gets a square to itself here
	const last: Point = { x: Math.max(0, columns - side), y: Math.max(0, rows - side) };
	const wanted: Point = { x: clamp(Math.round(x), 0, last.x), y: clamp(Math.round(y), 0, last.y) };
	const free = (p: Point) => !taken.some((box) => overlap({ ...p, width: side, height: side }, box));
	if (free(wanted)) return wanted;
	const near: { p: Point; far: number }[] = [];
	const reach = 6;
	for (let dx = -reach; dx <= reach; dx++) {
		for (let dy = -reach; dy <= reach; dy++) {
			const p = { x: wanted.x + dx, y: wanted.y + dy };
			if (p.x < 0 || p.y < 0 || p.x > last.x || p.y > last.y) continue;
			near.push({ p, far: Math.hypot(p.x - x, p.y - y) });
		}
	}
	near.sort((a, b) => a.far - b.far);
	return near.find(({ p }) => free(p))?.p ?? wanted; // so crowded that two have to share
}

export const overlap = (a: Box, b: Box): boolean =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
