/* Pictures from the vault, ready to be drawn. Each is read once and kept. */
import type { App, TFile } from "obsidian";
import type { Pictures } from "../draw/tokens";

/** Tokens never need more pixels than this. */
const TOKEN_SIDE = 400;

export class VaultPictures {
	private whole = new Map<string, Promise<ImageBitmap>>();
	private small = new Map<string, ImageBitmap | null>();

	constructor(
		private app: App,
		/** Called when a picture for a token is there. */
		private ready: () => void,
	) {}

	/** A picture for a token: null until it's there. */
	readonly token: Pictures = (path) => {
		const picture = this.small.get(path);
		if (picture !== undefined) return picture;
		this.small.set(path, null);
		void this.loadToken(path);
		return null;
	};

	private async loadToken(path: string): Promise<void> {
		try {
			const file = this.app.vault.getFileByPath(path);
			if (!file) return;
			const picture = await this.read(file);
			const scale = Math.min(1, TOKEN_SIDE / Math.min(picture.width, picture.height));
			const size = { resizeWidth: Math.round(picture.width * scale), resizeHeight: Math.round(picture.height * scale) };
			this.small.set(path, scale < 1 ? await createImageBitmap(picture, { ...size, resizeQuality: "high" }) : picture);
			this.ready();
		} catch {
			// Not a picture after all: the token keeps its letters
		}
	}

	/** A whole picture. Only the last few are kept, because maps are big. */
	full(file: TFile): Promise<ImageBitmap> {
		const key = `${file.path} ${file.stat.mtime}`;
		let picture = this.whole.get(key);
		if (!picture) {
			picture = this.read(file);
			picture.catch(() => this.whole.delete(key));
			this.whole.set(key, picture);
			const oldest = [...this.whole.keys()][0];
			if (this.whole.size > 4 && oldest) this.whole.delete(oldest);
		}
		return picture;
	}

	/** Reads a picture without keeping it. */
	async read(file: TFile): Promise<ImageBitmap> {
		const type = file.extension.toLowerCase() === "svg" ? "image/svg+xml" : "";
		const blob = new Blob([await this.app.vault.readBinary(file)], { type });
		return type ? fromSvg(blob) : createImageBitmap(blob);
	}

	/** Somebody changed or removed this file. */
	forget(path: string): void {
		this.small.delete(path);
		for (const key of this.whole.keys()) if (key.startsWith(`${path} `)) this.whole.delete(key);
	}
}

async function fromSvg(blob: Blob): Promise<ImageBitmap> {
	const address = URL.createObjectURL(blob);
	try {
		const image = new Image();
		image.src = address;
		await image.decode();
		return await createImageBitmap(image);
	} finally {
		URL.revokeObjectURL(address);
	}
}

/** The brightness of every pixel, for finding grid lines. Big pictures are read at half their size or less. */
export function brightness(picture: ImageBitmap): { gray: Uint8Array; width: number; height: number; scale: number } {
	const scale = Math.min(1, 2400 / Math.max(picture.width, picture.height));
	const width = Math.round(picture.width * scale);
	const height = Math.round(picture.height * scale);
	const canvas = new OffscreenCanvas(width, height);
	const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(picture, 0, 0, width, height);
	const { data } = ctx.getImageData(0, 0, width, height);
	const gray = new Uint8Array(width * height);
	for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 150 + data[i * 4 + 2]! * 29) >> 8;
	return { gray, width, height, scale };
}
