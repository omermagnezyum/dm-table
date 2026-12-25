/*
 * The map for the players' page, cut in pieces. A piece only has the squares the party knows: the others are left out
 * here, on the DM's computer, so nobody finds them by looking into the page. When a square opens up or is covered,
 * its piece is made again under another name, and the old one is gone.
 */
import type { BattleMap } from "../table/types";
import type { MapView } from "../table/view";
import { draw, type Gallery } from "./gallery";
import type { Pieces } from "./messages";

const SIDE = 8; // squares
const SHARPEST = 84; // pixels per square

export class MapPieces {
	/** What's on every piece now, by its place. */
	private keys: (string | null)[] = [];
	private of = "";

	constructor(private readonly gallery: Gallery) {}

	cut(map: BattleMap, view: MapView, picture: ImageBitmap): Pieces {
		const { columns, rows, known } = view;
		const { size, x, y } = map.grid;
		const same = `${map.path} ${size} ${x} ${y}`;
		if (this.of !== same) this.clear();
		this.of = same;
		const across = Math.ceil(columns / SIDE);
		const count = across * Math.ceil(rows / SIDE);
		const pixels = Math.min(SHARPEST, size);
		const ids: Pieces["ids"] = [];
		for (let i = 0; i < count; i++) {
			const left = (i % across) * SIDE;
			const top = Math.floor(i / across) * SIDE;
			let bits = "";
			for (let row = top; row < top + SIDE; row++) {
				for (let column = left; column < left + SIDE; column++) {
					bits += column < columns && row < rows && (!known || known[row * columns + column]) ? "1" : "0";
				}
			}
			const key = bits.includes("1") ? `${same} ${i} ${bits}` : null;
			const before = this.keys[i];
			if (before && before !== key) this.gallery.drop(before);
			this.keys[i] = key;
			ids.push(key && this.gallery.id(key, () => draw(SIDE * pixels, SIDE * pixels, 0.82, (ctx) => {
				const scale = pixels / size;
				ctx.drawImage(picture, -x * scale - left * pixels, -y * scale - top * pixels, picture.width * scale, picture.height * scale);
				[...bits].forEach((bit, n) => {
					if (bit === "0") ctx.clearRect((n % SIDE) * pixels, Math.floor(n / SIDE) * pixels, pixels, pixels);
				});
			})));
		}
		return { side: SIDE, across, ids };
	}

	clear(): void {
		for (const key of this.keys) if (key) this.gallery.drop(key);
		this.keys = [];
		this.of = "";
	}
}
