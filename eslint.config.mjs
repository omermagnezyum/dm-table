import obsidianmd from "eslint-plugin-obsidianmd";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig(
	globalIgnores(["node_modules", "main.js", "example", "versions.json", "package-lock.json"]),
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
			parserOptions: {
				projectService: { allowDefaultProject: ["*.mjs", "scripts/*.mjs", "manifest.json"] },
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: [".json"],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// This part doesn't run in Obsidian, but in the browser of a player
		files: ["src/players/page/**"],
		rules: {
			"no-restricted-globals": "off",
			"obsidianmd/prefer-active-doc": "off",
			"obsidianmd/prefer-instanceof": "off",
		},
	},
	{
		files: ["test/**"],
		rules: { "@typescript-eslint/no-floating-promises": "off" },
	},
);
