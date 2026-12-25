/* Areas of spells: which squares they cover, and their outline. */
import type { Area, Point } from "../table/types";

export const SHAPES: Record<Area["shape"], { name: string; feet: number; icon: string }> = {
	circle: { name: "Circle", feet: 20, icon: "circle" },
	cone: { name: "Cone", feet: 15, icon: "triangle" },
	line: { name: "Line", feet: 30, icon: "minus" },
	square: { name: "Square", feet: 10, icon: "square" },
};

/** Lines are 5 feet wide. */
const LINE_WIDTH = 5;

/** The corners of a cone, a line or a square, in squares. A circle has none. */
export function corners(area: Area, feetPerSquare: number): Point[] {
	const length = area.feet / feetPerSquare;
	const half = area.shape === "cone" ? length / 2 : LINE_WIDTH / feetPerSquare / 2;
	const turn = (x: number, y: number): Point => ({
		x: area.x + x * Math.cos(area.angle) - y * Math.sin(area.angle),
		y: area.y + x * Math.sin(area.angle) + y * Math.cos(area.angle),
	});
	switch (area.shape) {
		case "circle":
			return [];
		case "cone":
			return [turn(0, 0), turn(length, -half), turn(length, half)];
		case "line":
			return [turn(0, -half), turn(length, -half), turn(length, half), turn(0, half)];
		case "square":
			return [
				{ x: area.x, y: area.y },
				{ x: area.x + length, y: area.y },
				{ x: area.x + length, y: area.y + length },
				{ x: area.x, y: area.y + length },
			];
	}
}

/** An area as it lies on the map: `body` is half the size of whoever is in the middle of it, in squares. */
export type Laid = Area & { body?: number };

/** The radius of a circle, in squares. */
export const radius = (area: Laid, feetPerSquare: number): number => area.feet / feetPerSquare + (area.body ?? 0);

/** Is this point in the area? */
export function covers(area: Laid, p: Point, feetPerSquare: number): boolean {
	const length = area.feet / feetPerSquare;
	const x = p.x - area.x;
	const y = p.y - area.y;
	if (area.shape === "circle") return Math.hypot(x, y) <= radius(area, feetPerSquare);
	if (area.shape === "square") return x >= 0 && y >= 0 && x <= length && y <= length;
	const along = x * Math.cos(area.angle) + y * Math.sin(area.angle);
	const aside = Math.abs(y * Math.cos(area.angle) - x * Math.sin(area.angle));
	// A cone is as wide as it is long at every point along it
	return along >= 0 && along <= length && aside <= (area.shape === "cone" ? along / 2 : LINE_WIDTH / feetPerSquare / 2);
}

/** The squares that lie at least half in the area. */
export function squaresIn(area: Laid, columns: number, rows: number, feetPerSquare: number): Point[] {
	const reach = Math.ceil(radius(area, feetPerSquare)) + 1;
	const found: Point[] = [];
	for (let y = Math.max(0, Math.floor(area.y) - reach); y < Math.min(rows, area.y + reach); y++) {
		for (let x = Math.max(0, Math.floor(area.x) - reach); x < Math.min(columns, area.x + reach); x++) {
			if (mostly(area, x, y, feetPerSquare)) found.push({ x, y });
		}
	}
	return found;
}

/** Looks at 5 by 5 spots in the square. */
function mostly(area: Laid, x: number, y: number, feetPerSquare: number): boolean {
	const spots = 5;
	let inside = 0;
	for (let i = 0; i < spots; i++) {
		for (let j = 0; j < spots; j++) {
			if (covers(area, { x: x + (i + 0.5) / spots, y: y + (j + 0.5) / spots }, feetPerSquare)) inside++;
		}
	}
	return inside * 2 >= spots * spots;
}
