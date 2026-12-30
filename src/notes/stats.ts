/*
 * What the vault knows about a creature. The DM types a name, and this looks for its numbers and its picture:
 * in a note with that name, in the Fantasy Statblocks plugin if it's there, and in the System Reference Document.
 */
import { parseYaml, TFile, type App } from "obsidian";
import { singulars, titled } from "../table/creatures";
import type { Creature, Face } from "../table/types";
import { SRD_2014, SRD_2024 } from "./srd";

export type Edition = "2014" | "2024";

export type Stats = Partial<Pick<Creature, "hp" | "ac" | "initiative" | "size" | "picture">>;

const PICTURE_KEYS = ["token", "portrait", "image", "picture", "art", "cover"];
const PICTURES = /^(png|jpe?g|webp|gif|avif|bmp|svg)$/i;
const SIZES: Record<string, number> = { tiny: 0.5, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };

export const isPicture = (file: TFile): boolean => PICTURES.test(file.extension);

export interface Found {
	name: string;
	stats: Stats;
}

/** The real name of a monster, and everything the vault knows about it. */
export async function lookUp(app: App, typed: string, edition: Edition): Promise<Found> {
	const found: Found[] = [];
	for (const name of singulars(typed)) {
		const about = async (name: string) => {
			const note = noteOf(app, name);
			return note && fromNote(app, note);
		};
		let own = await about(name);
		const listed = (await fromStatblocks(app, own?.monster ?? name)) ?? fromSrd(own?.monster ?? name, edition);
		// "Goblin" is a Goblin Warrior in the rules, and the vault may have a note about that one
		if (!own && listed) own = await about(listed.name);
		if (own || listed) found.push({ name: own?.name ?? listed!.name, stats: { ...listed?.stats, ...own?.stats } });
	}
	// "Goblins" may have a note of its own, but it's the goblin that has hit points
	return found.find(({ stats }) => stats.hp !== undefined) ?? found[0] ?? { name: titled(typed), stats: {} };
}

/** What a character's own note says about them. */
export async function lookUpCharacter(app: App, name: string): Promise<Found> {
	const note = noteOf(app, name);
	return { name, stats: note ? (await fromNote(app, note)).stats : {} };
}

/** The note about somebody, if there is one. */
export function noteOf(app: App, name: string): TFile | null {
	const file = app.metadataCache.getFirstLinkpathDest(name, "");
	return file?.extension === "md" ? file : null;
}

/** Numbers from a note's properties or its stat block, and the first picture in it. */
async function fromNote(app: App, note: TFile): Promise<Found & { monster?: string }> {
	const cache = app.metadataCache.getFileCache(note);
	let source: Record<string, unknown> = { ...cache?.frontmatter };
	if (source.hp === undefined) {
		const block = /^```statblock[^\n]*\n([\s\S]*?)^```/m.exec(await app.vault.cachedRead(note));
		const written: unknown = block?.[1] ? readYaml(block[1]) : null;
		if (isObject(written)) source = { ...written, ...source };
	}
	const stats = numbers(source);
	const named = pictureIn(app, source, note);
	const embedded = cache?.embeds?.map((embed) => pictureAt(app, embed.link, note.path)).find(Boolean);
	const picture = named ?? embedded;
	if (picture) stats.picture = picture.path;
	return { name: note.basename, stats, monster: typeof source.monster === "string" ? source.monster : undefined };
}

/** The first of the properties for a picture that has one. */
function pictureIn(app: App, properties: Record<string, unknown>, note: TFile): TFile | undefined {
	return PICTURE_KEYS.map((key) => pictureAt(app, properties[key], note.path)).find((file) => file !== null);
}

/** Everybody whose note names a picture in its properties. */
export function peopleIn(app: App): Face[] {
	return app.vault.getMarkdownFiles().flatMap((note) => {
		const picture = pictureIn(app, { ...app.metadataCache.getFileCache(note)?.frontmatter }, note);
		return picture ? [{ name: note.basename, path: picture.path }] : [];
	});
}

/** A picture named in a property: "[[Asha.png]]", "Asha.png" or a path. `from` is the note that names it. */
function pictureAt(app: App, value: unknown, from: string): TFile | null {
	const first: unknown = Array.isArray(value) ? value.flat()[0] : value;
	if (typeof first !== "string") return null;
	const link = first.replace(/^!?\[\[|\]\]$/g, "").split("|")[0]!.split("#")[0]!;
	const file = app.metadataCache.getFirstLinkpathDest(link, from);
	return file && isPicture(file) ? file : null;
}

/** Fantasy Statblocks keeps a bestiary that other plugins may read. */
async function fromStatblocks(app: App, name: string): Promise<Found | null> {
	const api = (window as { FantasyStatblocks?: { getCreatureFromBestiary?: (name: string) => unknown } }).FantasyStatblocks;
	try {
		const creature: unknown = await api?.getCreatureFromBestiary?.(titled(name));
		if (!isObject(creature) || creature.hp === undefined) return null;
		const stats = numbers(creature);
		const picture = pictureAt(app, creature.image, "");
		if (picture) stats.picture = picture.path;
		return { name: typeof creature.name === "string" ? creature.name : titled(name), stats };
	} catch {
		return null; // it changed, or it isn't ready
	}
}

/** The numbers in a stat block. "22 (5d8)" is 22. */
function numbers(source: Record<string, unknown>): Stats {
	const stats: Stats = {};
	const abilities: unknown[] = Array.isArray(source.stats) ? source.stats : [];
	const dexterity = number(source.dex) ?? number(source.dexterity) ?? number(abilities[1]);
	stats.hp = number(source.hp) ?? number(source.max_hp);
	stats.ac = number(source.ac);
	stats.initiative = number(source.initiative) ?? (dexterity === undefined ? undefined : Math.floor((dexterity - 10) / 2));
	stats.size = typeof source.size === "string" ? SIZES[source.size.split(/\W/)[0]!.toLowerCase()] : undefined;
	for (const key of Object.keys(stats) as (keyof Stats)[]) if (stats[key] === undefined) delete stats[key];
	return stats;
}

function number(value: unknown): number | undefined {
	if (typeof value === "number") return value;
	const found = typeof value === "string" ? /[+-]?\d+/.exec(value) : null;
	return found ? Number(found[0]) : undefined;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export function readYaml(text: string): unknown {
	try {
		return parseYaml(text) as unknown;
	} catch {
		return null;
	}
}

/* The System Reference Document */

const LETTERS: Record<string, number> = { T: 0.5, S: 1, M: 1, L: 2, H: 3, G: 4 };
const lists = new Map<Edition, Map<string, Found>>();

function srd(edition: Edition): Map<string, Found> {
	let list = lists.get(edition);
	if (list) return list;
	list = new Map();
	for (const line of (edition === "2014" ? SRD_2014 : SRD_2024).trim().split("\n")) {
		const [name = "", hp, ac, initiative, size = "M"] = line.split("|");
		list.set(name.toLowerCase(), { name, stats: { hp: Number(hp), ac: Number(ac), initiative: Number(initiative), size: LETTERS[size] } });
	}
	lists.set(edition, list);
	return list;
}

/** In the DM's edition first, then in the other one. The 2024 rules call a plain goblin a Goblin Warrior. */
function fromSrd(name: string, edition: Edition): Found | null {
	const other = edition === "2014" ? "2024" : "2014";
	const key = name.toLowerCase();
	return srd(edition).get(key) ?? srd(edition).get(`${key} warrior`) ?? srd(other).get(key) ?? null;
}
