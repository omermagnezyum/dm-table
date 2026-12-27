/* The fog, as a soft shadow over the squares the party doesn't know. */

/** Spots per square. */
const DETAIL = 4;
/** How far the shadow reaches into a square they do know, in squares. */
const REACH = 0.45;

/**
 * How dark every spot is, from 0 to 255. Unknown squares are completely dark, and the shadow gets softer inside the known
 * ones, so nothing shows of a square that nobody has seen.
 */
export function shadow(known: Uint8Array, columns: number, rows: number): Uint8ClampedArray {
	const width = columns * DETAIL;
	const dark = new Uint8ClampedArray(width * rows * DETAIL);
	// Past the edge of the map there's nothing to hide
	const isKnown = (x: number, y: number) => x < 0 || y < 0 || x >= columns || y >= rows || known[y * columns + x] === 1;
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			const unknown = isKnown(x, y) ? neighbors.filter(([dx, dy]) => !isKnown(x + dx, y + dy)) : null;
			if (unknown?.length === 0) continue;
			for (let j = 0; j < DETAIL; j++) {
				for (let i = 0; i < DETAIL; i++) {
					const at = (y * DETAIL + j) * width + x * DETAIL + i;
					dark[at] = unknown ? 255 * edge(unknown, (i + 0.5) / DETAIL, (j + 0.5) / DETAIL) : 255;
				}
			}
		}
	}
	return dark;
}

const neighbors = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy] as const)).filter(([dx, dy]) => dx || dy);

/** The shadow at one spot of a known square, from the unknown squares around it. */
function edge(unknown: (readonly [number, number])[], x: number, y: number): number {
	let nearest = 1;
	for (const [dx, dy] of unknown) {
		const across = dx < 0 ? x : dx > 0 ? 1 - x : 0;
		const down = dy < 0 ? y : dy > 0 ? 1 - y : 0;
		nearest = Math.min(nearest, Math.hypot(across, down));
	}
	const t = Math.max(0, 1 - nearest / REACH);
	return t * t * (3 - 2 * t);
}

/** Keeps the shadow as a small picture until the known squares change. */
export class Shade {
	private of: Uint8Array | undefined;
	private canvas: HTMLCanvasElement | undefined;

	/** It makes its own canvas after this one, so that both belong to the same window. */
	constructor(private like: HTMLCanvasElement) {}

	picture(known: Uint8Array, columns: number, rows: number): HTMLCanvasElement {
		const same = this.canvas && this.of?.length === known.length && this.of.every((value, i) => value === known[i]);
		if (same && this.canvas!.width === columns * DETAIL) return this.canvas!;
		const canvas = this.like.cloneNode() as HTMLCanvasElement;
		Object.assign(canvas, { width: columns * DETAIL, height: rows * DETAIL });
		const pixels = new ImageData(canvas.width, canvas.height);
		shadow(known, columns, rows).forEach((value, i) => (pixels.data[i * 4 + 3] = value));
		canvas.getContext("2d")!.putImageData(pixels, 0, 0);
		this.of = known.slice();
		return (this.canvas = canvas);
	}
}
