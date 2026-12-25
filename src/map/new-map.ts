/* A picture becomes a battle map. */
import type { TFile } from "obsidian";
import { commonGrid, gridFromName, gridFromPixels } from "../geometry/grid";
import { brightness } from "../notes/pictures";
import type { BattleMap, Grid } from "../table/types";

export async function newMap(file: TFile, picture: ImageBitmap): Promise<BattleMap> {
	const { width, height } = picture;
	const drawn = findGrid(picture);
	return {
		path: file.path,
		width,
		height,
		grid: gridFromName(file.basename, width, height) ?? drawn ?? commonGrid(width, height),
		showGrid: !drawn, // it has lines of its own
		tokens: [],
		areas: [],
		fog: { on: false, sight: 30, squares: "" },
	};
}

/** The squares that are drawn on a picture, in pixels of the whole picture. */
export function findGrid(picture: ImageBitmap): Grid | null {
	const { gray, width, height, scale } = brightness(picture);
	const grid = gridFromPixels(gray, width, height);
	return grid && { size: grid.size / scale, x: grid.x / scale, y: grid.y / scale };
}
