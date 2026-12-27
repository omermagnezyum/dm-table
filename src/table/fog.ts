/*
 * What the party knows of a map, square by square.
 *
 * Squares open up by themselves around the party, and stay open. The DM can also open and cover squares by hand,
 * and what's covered by hand stays dark until it's opened by hand again.
 */
import type { Box, Fog, Point } from "./types";

export const DARK = 0;
export const SEEN = 1;
export const OPENED = 2;
export const COVERED = 3;

/** One number per square, row by row. */
export type Squares = Uint8Array;

export const known = (square: number | undefined): boolean => square === SEEN || square === OPENED;

/** Opens what somebody at this place sees. `reach` is in squares, counted from their edge. True if anything opened. */
export function look(squares: Squares, columns: number, from: Point, size: number, reach: number): boolean {
	const rows = squares.length / columns;
	const middle = { x: from.x + size / 2, y: from.y + size / 2 };
	const far = reach + size / 2;
	let opened = false;
	for (let y = Math.max(0, Math.floor(middle.y - far)); y < Math.min(rows, middle.y + far); y++) {
		for (let x = Math.max(0, Math.floor(middle.x - far)); x < Math.min(columns, middle.x + far); x++) {
			const at = y * columns + x;
			if (squares[at] !== DARK || Math.hypot(x + 0.5 - middle.x, y + 0.5 - middle.y) > far) continue;
			squares[at] = SEEN;
			opened = true;
		}
	}
	return opened;
}

/** Opens or covers a piece of the map by hand. */
export function paint(squares: Squares, columns: number, box: Box, value: typeof OPENED | typeof COVERED): void {
	const rows = squares.length / columns;
	for (let y = Math.max(0, box.y); y < Math.min(rows, box.y + box.height); y++) {
		for (let x = Math.max(0, box.x); x < Math.min(columns, box.x + box.width); x++) squares[y * columns + x] = value;
	}
}

/** What the party has seen is dark again. What was opened or covered by hand stays that way. */
export const forget = (squares: Squares): Squares => squares.map((square) => (square === SEEN ? DARK : square));

/** The same knowledge on another grid, for when the DM corrects the size of the squares. */
export function regrid(squares: Squares, columns: number, toColumns: number, toRows: number): Squares {
	const rows = squares.length / columns;
	const result = new Uint8Array(toColumns * toRows);
	for (let y = 0; y < toRows; y++) {
		for (let x = 0; x < toColumns; x++) {
			const fromX = Math.floor(((x + 0.5) / toColumns) * columns);
			const fromY = Math.floor(((y + 0.5) / toRows) * rows);
			result[y * toColumns + x] = squares[fromY * columns + fromX] ?? DARK;
		}
	}
	return result;
}

/* Saved as runs: "0*120 1*7 0*33" is 120 dark squares, 7 seen ones and 33 dark ones. */

export function write(squares: Squares): Fog["squares"] {
	const runs: string[] = [];
	for (let i = 0; i < squares.length; ) {
		let end = i;
		while (end < squares.length && squares[end] === squares[i]) end++;
		runs.push(`${squares[i]}*${end - i}`);
		i = end;
	}
	return runs.join(" ");
}

export function read(saved: Fog["squares"], count: number): Squares {
	const squares = new Uint8Array(count);
	let at = 0;
	for (const run of saved.split(" ")) {
		const [value, length] = run.split("*").map(Number);
		if (value === undefined || !length) continue;
		squares.fill(value, at, Math.min(count, at + length));
		at += length;
	}
	return squares;
}
