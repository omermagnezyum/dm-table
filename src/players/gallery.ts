/*
 * The pictures on the players' page. Each gets a name that nobody can guess, and nothing else on this computer can be
 * asked for: not a file, and not a piece of the map that the players haven't been sent.
 */
import { randomBytes } from "node:crypto";

export class Gallery {
	private ids = new Map<string, string>();
	private pictures = new Map<string, Promise<Buffer>>();

	/** The id of a picture. `key` says what it shows, and `make` draws it the first time. */
	id(key: string, make: () => Promise<Blob>): string {
		let id = this.ids.get(key);
		if (id) return id;
		id = randomBytes(12).toString("base64url");
		this.ids.set(key, id);
		const picture = make().then(async (blob) => Buffer.from(await blob.arrayBuffer()));
		picture.catch(() => this.drop(key)); // so it's tried again
		this.pictures.set(id, picture);
		return id;
	}

	get(id: string): Promise<Buffer> | undefined {
		return this.pictures.get(id);
	}

	/** Takes a picture away. Whoever asks for it from now on gets nothing. */
	drop(key: string): void {
		const id = this.ids.get(key);
		if (id) this.pictures.delete(id);
		this.ids.delete(key);
	}

	clear(): void {
		this.ids.clear();
		this.pictures.clear();
	}
}

/** Draws something of this size, and gives it back as a picture file. */
export function draw(width: number, height: number, quality: number, paint: (ctx: OffscreenCanvasRenderingContext2D) => void): Promise<Blob> {
	const canvas = new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
	const ctx = canvas.getContext("2d")!;
	ctx.imageSmoothingQuality = "high";
	paint(ctx);
	return canvas.convertToBlob({ type: "image/webp", quality });
}
