/* The scenes of a session note, with the files they point to. */
import { getLinkpath, resolveSubpath, type App, type TFile } from "obsidian";
import type { Typed } from "../table/creatures";
import { readContents, readEncounter, readScenes, type Contents } from "./markdown";
import { isPicture, readYaml } from "./stats";

export type Sound = { name: string; file: TFile } | { name: string; video: string };

export interface Encounter {
	name: string;
	creatures: Typed[];
}

export interface Scene {
	note: TFile;
	title: string;
	/** The line of its heading in the note. */
	line: number;
	summary: string;
	pictures: TFile[];
	sounds: Sound[];
	encounters: Encounter[];
}

const SOUNDS = /^(mp3|ogg|oga|opus|wav|m4a|flac|3gp|webm)$/i;

/** `block` and `level` are explained at readScenes(). */
export async function scenesOf(app: App, note: TFile, block?: number, level?: number): Promise<Scene[]> {
	const text = await app.vault.cachedRead(note);
	return Promise.all(
		readScenes(text, block, level).map(async ({ title, line, text }) => {
			const contents = readContents(text);
			const scene: Scene = { note, title, line, summary: contents.summary, pictures: [], sounds: [], encounters: [] };
			await collect(app, note, contents, scene, true);
			return scene;
		}),
	);
}

/** Adds what's there to the scene, also from notes that are shown inside this one. */
async function collect(app: App, from: TFile, contents: Contents, scene: Scene, lookInside: boolean): Promise<void> {
	for (const { target, shown } of contents.links) {
		const file = app.metadataCache.getFirstLinkpathDest(getLinkpath(target), from.path);
		if (!file) continue;
		if (isPicture(file)) {
			if (!scene.pictures.includes(file)) scene.pictures.push(file);
		} else if (SOUNDS.test(file.extension)) {
			if (!scene.sounds.some((sound) => "file" in sound && sound.file === file)) scene.sounds.push({ name: file.basename, file });
		} else if (shown && lookInside && file.extension === "md") {
			await collect(app, file, readContents(await shownPart(app, file, target)), scene, false);
		}
	}
	for (const { id, name } of contents.videos) scene.sounds.push({ name, video: id });
	for (const text of contents.encounters) {
		const block = readYaml(text);
		const creatures = readEncounter(block);
		const name = (block as { name?: unknown } | null)?.name;
		if (creatures.length) scene.encounters.push({ name: typeof name === "string" ? name : inWords(creatures), creatures });
	}
	for (const creatures of contents.fights) scene.encounters.push({ name: inWords(creatures), creatures });
}

/** "![[Note#Heading]]" shows only that part of the note. */
async function shownPart(app: App, file: TFile, target: string): Promise<string> {
	const text = await app.vault.cachedRead(file);
	const cache = app.metadataCache.getFileCache(file);
	const part = cache && target.includes("#") ? resolveSubpath(cache, target.slice(target.indexOf("#"))) : null;
	return part ? text.slice(part.start.offset, part.end?.offset) : text;
}

const inWords = (creatures: Typed[]): string => creatures.map(({ name, count }) => (count > 1 ? `${count} ${name}` : name)).join(", ");

/** Is there anything to show, play or run? */
export const hasSomething = (scene: Scene): boolean => scene.pictures.length + scene.sounds.length + scene.encounters.length > 0;

/** Does this look like a battle map? Its name says so, or gives its size in squares. */
export function looksLikeMap(file: TFile): boolean {
	return /\bbattle\s?-?maps?\b|\bmap\b/i.test(file.basename.replace(/_/g, " ")) || /(?<!\d)\d{1,3}\s*[x×]\s*\d{1,3}(?!\d)/i.test(file.basename);
}

