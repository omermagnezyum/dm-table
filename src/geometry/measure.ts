/* Distances on a grid. */
import type { Point } from "../table/types";

/** How a diagonal step is counted: 5 feet each, 5 and then 10, or measured with a ruler. */
export type Diagonals = "5" | "5-10" | "straight";

/** The length of a line from square to square, in feet. */
export function distance(line: Point[], feetPerSquare: number, diagonals: Diagonals): number {
	let squares = 0;
	let steps = 0; // diagonal steps so far, for "5, then 10"
	for (let i = 1; i < line.length; i++) {
		const from = line[i - 1]!;
		const to = line[i]!;
		const across = Math.abs(to.x - from.x);
		const down = Math.abs(to.y - from.y);
		if (diagonals === "straight") {
			squares += Math.hypot(across, down);
			continue;
		}
		const diagonal = Math.round(Math.min(across, down));
		squares += Math.round(Math.max(across, down));
		if (diagonals === "5-10") squares += Math.floor((steps + diagonal) / 2) - Math.floor(steps / 2);
		steps += diagonal;
	}
	return Math.round(squares * feetPerSquare);
}

/** The middle of the square somebody points at. */
export const middle = (p: Point): Point => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 });

/** The corner of a square that's nearest. */
export const corner = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
