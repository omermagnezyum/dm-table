/*
 * Finding the squares of a battle map. In this order: a size in the file's name ("Cave 24x16.jpg"), grid lines drawn
 * on the picture, and the sizes that map makers commonly use. The DM can always correct it.
 */
import type { BattleMap, Grid } from "../table/types";
import { clamp } from "./measure";

/** Pixels per square that maps for virtual tabletops usually have, the likeliest first. */
const COMMON_SIZES = [70, 100, 140, 72, 150, 50, 128, 64, 200, 256, 300];
const FEWEST = 4;
const MOST = 250;

/** How many squares fit on a map, counting the ones the edge cuts off. */
export function squaresOn(map: Pick<BattleMap, "width" | "height" | "grid">): { columns: number; rows: number } {
	const count = (length: number, start: number) => clamp(Math.ceil((length - start) / map.grid.size - 0.02), 1, 400);
	return { columns: count(map.width, map.grid.x), rows: count(map.height, map.grid.y) };
}

/** "Cave 24x16.jpg" is 24 squares wide and 16 high, if the picture has about that shape. */
export function gridFromName(name: string, width: number, height: number): Grid | null {
	for (const [, across, down] of name.matchAll(/(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/gi)) {
		const columns = Number(across);
		const rows = Number(down);
		if (columns < FEWEST || rows < FEWEST || columns > MOST || rows > MOST) continue;
		const stretch = width / columns / (height / rows);
		if (Math.abs(stretch - 1) < 0.06) return { size: width / columns, x: 0, y: 0 };
	}
	return null;
}

/** The size most map makers would have used for a picture like this. */
export function commonGrid(width: number, height: number): Grid {
	const fits = (size: number) => width % size === 0 && height % size === 0 && width / size >= 12 && width / size <= 44;
	return { size: COMMON_SIZES.find(fits) ?? width / 24, x: 0, y: 0 };
}

/**
 * Looks for grid lines in a picture. `gray` holds its brightness, row by row.
 * Gives null when there are no lines, or none that can be told from the rest of the picture.
 */
export function gridFromPixels(gray: Uint8Array, width: number, height: number): Grid | null {
	return gridOf(gray, width, height, "dark") ?? gridOf(gray, width, height, "light");
}

function gridOf(gray: Uint8Array, width: number, height: number, tone: "dark" | "light"): Grid | null {
	const across = rhythm(lines(gray, width, height, true, tone));
	const down = rhythm(lines(gray, width, height, false, tone));
	if (!across || !down || Math.abs(across.size / down.size - 1) > 0.02) return null;
	const found = (across.size * width + down.size * height) / (width + height);
	// Most maps hold a whole number of squares, and then the lines can't be a few pixels off
	const whole = width / Math.round(width / found);
	const size = Math.abs(whole / found - 1) < 0.004 ? whole : found;
	return { size, x: before(across.start, size), y: before(down.start, size) };
}

/** The first square may be cut off, so it starts at 0 or a little before. */
function before(start: number, size: number): number {
	const slack = Math.max(2.5, size * 0.045);
	return start < slack || start > size - slack ? 0 : start - size;
}

/** How much every column (or row) of pixels looks like a thin line: darker, or lighter, than what's on both sides of it. */
function lines(gray: Uint8Array, width: number, height: number, columns: boolean, tone: "dark" | "light"): Float32Array {
	const length = columns ? width : height;
	const other = columns ? height : width;
	const step = columns ? 1 : width;
	const profile = new Float32Array(length);
	for (let i = 2; i < length - 2; i++) {
		let sum = 0;
		for (let j = 0; j < other; j++) {
			const at = columns ? j * width + i : i * width + j;
			sum += clamp(gray[at - 2 * step]! + gray[at + 2 * step]! - 2 * gray[at]!, -60, 60);
		}
		profile[i] = Math.max(0, tone === "dark" ? sum : -sum) / other;
	}
	return profile;
}

/** The distance at which the lines come back, and where the first one is. */
function rhythm(profile: Float32Array): { size: number; start: number } | null {
	const mean = profile.reduce((sum, value) => sum + value, 0) / profile.length;
	if (!mean) return null;
	const tries: { size: number; start: number; score: number }[] = [];
	const longest = Math.min(320, profile.length / FEWEST);
	for (let size = 20; size <= longest; size += 0.25) tries.push({ size, ...comb(profile, size, mean) });
	const best = tries.reduce((a, b) => (b.score > a.score ? b : a), { size: 0, start: 0, score: 0 });
	if (!best.score) return null;
	// Its neighbors do about as well, because a line is a pixel or two wide. The truth is in the middle.
	const at = tries.indexOf(best);
	let first = at;
	let last = at;
	while ((tries[first - 1]?.score ?? 0) > best.score * 0.95) first--;
	while ((tries[last + 1]?.score ?? 0) > best.score * 0.95) last++;
	return tries[Math.round((first + last) / 2)]!;
}

/** How well lines at this distance fit, wherever the first one is. */
function comb(profile: Float32Array, size: number, mean: number): { start: number; score: number } {
	const teeth = Math.floor(profile.length / size);
	let best = { start: 0, score: 0 };
	for (let start = 0; start < size; start++) {
		let sum = 0;
		let hits = 0;
		for (let k = 0; k < teeth; k++) {
			const at = Math.round(start + k * size);
			const value = Math.max(profile[at] ?? 0, profile[at + 1] ?? 0);
			sum += Math.min(value, mean * 12);
			if (value > mean * 2) hits++;
		}
		// Twice the real size has a line at every step too, so more teeth count for more
		const score = hits < teeth * 0.6 ? 0 : (sum / teeth) * Math.sqrt(teeth);
		if (score > best.score) best = { start, score };
	}
	return best;
}
