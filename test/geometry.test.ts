import assert from "node:assert/strict";
import { test } from "node:test";
import { covers, squaresIn } from "../src/geometry/areas";
import { commonGrid, gridFromName, gridFromPixels, squaresOn } from "../src/geometry/grid";
import { distance } from "../src/geometry/measure";
import { landing } from "../src/geometry/place";
import type { Area } from "../src/table/types";

const area = (shape: Area["shape"], feet: number, x = 0, y = 0, angle = 0): Area => ({ id: "a", shape, feet, x, y, angle, color: "" });

test("a diagonal costs 5 feet, 5 and then 10, or its real length", () => {
	const line = [{ x: 0, y: 0 }, { x: 3, y: 4 }];
	assert.equal(distance(line, 5, "5"), 20);
	assert.equal(distance(line, 5, "5-10"), 25);
	assert.equal(distance(line, 5, "straight"), 25);
	assert.equal(distance([{ x: 0, y: 0 }, { x: 2, y: 2 }], 5, "5-10"), 15);
});

test("a fireball covers the squares that lie mostly within 20 feet", () => {
	const squares = squaresIn(area("circle", 20, 10, 10), 30, 30, 5);
	assert.equal(squares.length, 52);
	assert.ok(squares.every((p) => p.x >= 6 && p.x < 14 && p.y >= 6 && p.y < 14));
});

test("a cone is as wide as it is long, and starts where it's put", () => {
	const cone = area("cone", 15);
	assert.ok(covers(cone, { x: 2.9, y: 1.4 }, 5));
	assert.ok(!covers(cone, { x: 1, y: 0.6 }, 5));
	assert.ok(!covers(cone, { x: -0.1, y: 0 }, 5));
});

test("an aura of 5 feet reaches everybody next to its middle", () => {
	const aura = { ...area("circle", 5, 5.5, 5.5), body: 0.5 };
	const squares = squaresIn(aura, 20, 20, 5);
	for (const [x, y] of [[4, 5], [6, 5], [5, 4], [5, 6]]) assert.ok(squares.some((p) => p.x === x && p.y === y));
	assert.ok(!squares.some((p) => p.x === 7));
});

test("a token lands on the nearest free square, and never off the map", () => {
	const taken = [{ x: 3, y: 3, width: 1, height: 1 }];
	assert.deepEqual(landing(3.2, 3.1, 1, [], 10, 10), { x: 3, y: 3 });
	const beside = landing(3.4, 3.1, 1, taken, 10, 10);
	assert.deepEqual(beside, { x: 4, y: 3 });
	assert.deepEqual(landing(99, -5, 2, [], 10, 10), { x: 8, y: 0 });
	assert.deepEqual(landing(3, 3, 1, taken, 1, 1), { x: 0, y: 0 });
});

test("the size in a file's name is used only when the picture has that shape", () => {
	assert.deepEqual(gridFromName("Cave [24x16].jpg", 2400, 1600), { size: 100, x: 0, y: 0 });
	assert.deepEqual(gridFromName("Cave 24 X 16", 1200, 800), { size: 50, x: 0, y: 0 });
	assert.equal(gridFromName("Cave 24x16", 1000, 1000), null);
	assert.equal(gridFromName("Photo 2400x1600", 2400, 1600), null);
	assert.equal(commonGrid(2100, 1400).size, 70);
});

test("grid lines are found, also when the first square is cut off", () => {
	const width = 640;
	const height = 480;
	const draw = (size: number, x: number, y: number) => {
		const gray = new Uint8Array(width * height);
		for (let row = 0; row < height; row++) {
			for (let column = 0; column < width; column++) {
				const noise = (column * 7919 + row * 104729) % 23;
				const line = (column - x + size) % size === 0 || (row - y + size) % size === 0;
				gray[row * width + column] = 120 + noise - (line ? 50 : 0);
			}
		}
		return gray;
	};
	assert.deepEqual(gridFromPixels(draw(40, 0, 0), width, height), { size: 40, x: 0, y: 0 });
	const cut = gridFromPixels(draw(50, 20, 30), width, height);
	assert.ok(cut && Math.abs(cut.size - 50) < 0.3 && Math.abs(cut.x + 30) <= 2 && Math.abs(cut.y + 20) <= 2, JSON.stringify(cut));
	assert.equal(gridFromPixels(draw(100000, 5, 5), width, height), null);
	assert.deepEqual(squaresOn({ width: 640, height: 480, grid: { size: 50, x: -30, y: -20 } }), { columns: 14, rows: 10 });
});
