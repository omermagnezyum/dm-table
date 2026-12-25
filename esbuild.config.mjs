/*
 * Turns src/ into main.js.
 *   npm run dev      builds into the example vault, again after every change
 *   npm run build    the version for a release
 */
import esbuild from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import { builtinModules } from "node:module";

const production = process.argv[2] === "production";
const vault = "example/.obsidian/plugins/dm-table-vtt";

const banner = `/*
 * DM Table. This file is made from the source at https://github.com/omermagnezyum/dm-table
 */`;

/** The players' page is a small website of its own. It goes into main.js as text. */
const playersPage = {
	name: "players-page",
	setup(build) {
		build.onResolve({ filter: /^players-page$/ }, ({ path }) => ({ path, namespace: "players-page" }));
		build.onLoad({ filter: /.*/, namespace: "players-page" }, async () => {
			const page = async (file) => {
				const result = await esbuild.build({ entryPoints: [`src/players/page/${file}`], bundle: true, minify: production, write: false, metafile: true, target: "es2020" });
				return { text: result.outputFiles[0].text, files: Object.keys(result.metafile.inputs) };
			};
			const [script, styles] = [await page("page.ts"), await page("page.css")];
			return {
				contents: `export const script = ${JSON.stringify(script.text)};\nexport const styles = ${JSON.stringify(styles.text)};`,
				loader: "js",
				resolveDir: ".",
				watchFiles: [...script.files, ...styles.files].map((file) => `${import.meta.dirname}/${file}`),
			};
		});
	},
};

/** While developing, the example vault always has the latest version. */
const intoVault = {
	name: "into-vault",
	setup(build) {
		build.onEnd(async () => {
			await mkdir(vault, { recursive: true });
			for (const file of ["main.js", "manifest.json", "styles.css"]) await copyFile(file, `${vault}/${file}`);
		});
	},
};

const context = await esbuild.context({
	banner: { js: banner },
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: ["obsidian", "electron", "bufferutil", "utf-8-validate", ...builtinModules, "node:*"],
	platform: "node",
	format: "cjs",
	target: "es2022",
	loader: { ".html": "text", ".webp": "binary" },
	plugins: production ? [playersPage] : [playersPage, intoVault],
	minify: production,
	sourcemap: production ? false : "inline",
	treeShaking: true,
	outfile: "main.js",
	logLevel: "info",
});

if (production) {
	await context.rebuild();
	await context.dispose();
} else await context.watch();
