/* The pieces of the map, as they come in. */
import type { Camera } from "../../draw/camera";
import type { Pieces } from "../messages";

const AT_ONCE = 6;

export class Ground {
	private pieces: Pieces = { side: 1, across: 1, ids: [] };
	/** What's drawn in every place. An old piece stays until the new one is there; the fog covers what it shouldn't show. */
	private shown: ({ id: string; picture: ImageBitmap } | null)[] = [];
	private loading = new Set<string>();

	constructor(private readonly ready: () => void) {}

	set(pieces: Pieces, sameMap: boolean): void {
		this.pieces = pieces;
		if (!sameMap) this.shown = [];
		this.shown = pieces.ids.map((id, i) => (id ? (this.shown[i] ?? null) : null));
		this.load();
	}

	private load(): void {
		this.pieces.ids.forEach((id, i) => {
			if (!id || this.shown[i]?.id === id || this.loading.has(id) || this.loading.size >= AT_ONCE) return;
			this.loading.add(id);
			loadPicture(id)
				.then((picture) => {
					// It may be out of date by now
					if (this.pieces.ids[i] === id) this.shown[i] = { id, picture };
				})
				.catch(() => {
					// It's gone, and the next message brings the name of the new one
				})
				.finally(() => {
					this.loading.delete(id);
					this.load();
					this.ready();
				});
		});
	}

	draw(ctx: CanvasRenderingContext2D, camera: Camera): void {
		const { side, across } = this.pieces;
		this.shown.forEach((piece, i) => {
			if (!piece) return;
			const column = i % across;
			const row = Math.floor(i / across);
			// On whole pixels, or a thin line shows between the pieces
			const from = camera.toView({ x: column * side, y: row * side });
			const to = camera.toView({ x: (column + 1) * side, y: (row + 1) * side });
			const x = Math.round(from.x);
			const y = Math.round(from.y);
			ctx.drawImage(piece.picture, x, y, Math.round(to.x) - x, Math.round(to.y) - y);
		});
	}
}

export async function loadPicture(id: string): Promise<ImageBitmap> {
	const response = await fetch(`picture/${id}`);
	if (!response.ok) throw new Error(String(response.status));
	return createImageBitmap(await response.blob());
}
