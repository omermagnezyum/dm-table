/* Files that go into main.js as they are: see esbuild.config.mjs. */

declare module "*.webp" {
	const bytes: Uint8Array<ArrayBuffer>;
	export default bytes;
}

declare module "*.html" {
	const text: string;
	export default text;
}

/** The players' page: its script, made from src/players/page/page.ts, and its styles. */
declare module "players-page" {
	export const script: string;
	export const styles: string;
}
