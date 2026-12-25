/*
 * Reading a session note. Every heading is a scene, and what's under it is what the DM can show, play and run:
 * pictures, music and fights. Nothing here needs a special format.
 */
import { readTyped, type Typed } from "../table/creatures";

/** A heading and everything under it. */
export interface Section {
	title: string;
	/** The line of the heading, counted from 0. */
	line: number;
	level: number;
	text: string;
}

export interface Contents {
	/** The first words under the heading. */
	summary: string;
	/** Links to files in the vault, in the order they come. `shown` ones have a "!" and are visible on the page. */
	links: { target: string; shown: boolean }[];
	videos: { id: string; name: string }[];
	/** The text of ```encounter blocks, and lines like "Fight: 3 goblins, ogre". */
	encounters: string[];
	fights: Typed[][];
}

/**
 * The scenes of a note. `block` is the line of the ```dm-table block, if that's what asks: it lists the headings below
 * the one it stands under. Otherwise it's the whole note. `level` picks a level of headings by hand (2 for "##").
 */
export function readScenes(text: string, block?: number, level?: number): Section[] {
	const lines = text.split("\n");
	const headings = readHeadings(lines);
	const after = headings.filter((heading) => heading.line > (block ?? -1));
	const above = headings.filter((heading) => heading.line < (block ?? 0)).pop();
	const end = above ? after.find((heading) => heading.level <= above.level)?.line : undefined;
	const inside = after.filter((heading) => end === undefined || heading.line < end);
	const candidates = inside.length ? inside : after;
	const wanted = level ?? sceneLevel(candidates.map((heading) => heading.level));
	return candidates
		.filter((heading) => heading.level === wanted)
		.map((heading) => {
			const next = headings.find((other) => other.line > heading.line && other.level <= heading.level);
			return { ...heading, text: lines.slice(heading.line + 1, next?.line).join("\n") };
		});
}

/** The highest level with several headings: a single "# Session 1" at the top is a title, not a scene. */
function sceneLevel(levels: number[]): number {
	const sorted = [...new Set(levels)].sort((a, b) => a - b);
	return sorted.find((level) => levels.filter((one) => one === level).length > 1) ?? sorted[0] ?? 0;
}

function readHeadings(lines: string[]): Omit<Section, "text">[] {
	const headings: Omit<Section, "text">[] = [];
	let fence = "";
	lines.forEach((text, line) => {
		const mark = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
		if (mark && (!fence || mark.startsWith(fence))) fence = fence ? "" : mark;
		const heading = fence ? null : /^(#{1,6})\s+(.+?)\s*#*$/.exec(text);
		if (heading) headings.push({ level: heading[1]!.length, title: plain(heading[2]!), line });
	});
	return headings;
}

export function readContents(text: string): Contents {
	const encounters = [...text.matchAll(/^[ \t>]*```encounter[^\n]*\n([\s\S]*?)^[ \t>]*```/gm)].map((found) => found[1]!);
	const prose = text.replace(/^[ \t>]*(```|~~~)[\s\S]*?^[ \t>]*\1/gm, "").replace(/%%[\s\S]*?%%/g, "");
	const links = [...prose.matchAll(/(!?)\[\[([^\]]+)\]\]|(!?)\[[^\]]*\]\((?!https?:)([^)\s]+)[^)]*\)/g)].map((found) => ({
		target: (found[2] ?? decode(found[4] ?? "")).split("|")[0]!.replace(/\\$/, ""),
		shown: (found[1] ?? found[3]) === "!",
	}));
	const videos: Contents["videos"] = [];
	for (const [, name, bracketed, bare] of prose.matchAll(/\[([^\]]*)\]\((https?:[^)\s]+)[^)]*\)|(https?:[^\s<>)\]]+)/g)) {
		const id = videoId(bracketed ?? bare ?? "");
		if (id && !videos.some((video) => video.id === id)) videos.push({ id, name: plain(name ?? "") || "YouTube" });
	}
	const fights = [...prose.matchAll(/^[\s>*+-]*(?:fight|combat|encounter)\W*:\W*(.+)$/gim)].map((found) => readTyped(plain(found[1]!)));
	return { summary: summary(prose), links, videos, encounters, fights: fights.filter((fight) => fight.length) };
}

/** The first line that says something. */
function summary(prose: string): string {
	for (const line of prose.split("\n")) {
		if (/^\s*(#|\||!\[|---|\[!)/.test(line.replace(/^[\s>]+/, ""))) continue;
		const words = plain(line);
		if (words) return words.length > 110 ? `${words.slice(0, 108).replace(/\s+\S*$/, "")}…` : words;
	}
	return "";
}

/** Text without its Markdown. */
export function plain(text: string): string {
	return text
		.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\*\*|__|==|~~|`/g, "")
		.replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\W|$)/g, "$1$2")
		.replace(/^[\s>]*(?:[-*+]|\d+[.)])?\s*(?:\[.\]\s)?/, "")
		.trim();
}

/** The id of a YouTube video, or nothing for any other address. */
export function videoId(address: string): string | undefined {
	if (!/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i.test(address)) return undefined;
	return /(?:[?&]v=|youtu\.be\/|\/embed\/|\/live\/|\/shorts\/)([\w-]{11})/.exec(address)?.[1];
}

function decode(link: string): string {
	try {
		return decodeURIComponent(link);
	} catch {
		return link;
	}
}

/**
 * The creatures of an ```encounter block, the way the Initiative Tracker plugin writes them:
 * "- 3: Goblin", "- Ogre, 59, 11", or { creature: Goblin, name: Boss, hp: 12 }.
 */
export function readEncounter(block: unknown): Typed[] {
	const list = (block as { creatures?: unknown } | null)?.creatures;
	return (Array.isArray(list) ? list : []).flatMap((entry: unknown): Typed[] => {
		if (typeof entry === "string") return named(entry.split(","), 1);
		if (Array.isArray(entry)) return named(entry, 1);
		if (typeof entry !== "object" || !entry) return [];
		const one = entry as Record<string, unknown>;
		if (one.creature) return named([one.name ?? one.creature, one.hp, one.ac], 1);
		return Object.entries(one).flatMap(([count, value]) => {
			const what = Array.isArray(value) ? value : typeof value === "object" && value ? null : String(value).split(",");
			if (what) return named(what, howMany(count));
			const inner = value as Record<string, unknown>;
			return named([inner.name ?? inner.creature, inner.hp, inner.ac], howMany(count));
		});
	});
}

function named([name, hp, ac]: unknown[], count: number): Typed[] {
	const first: unknown = Array.isArray(name) ? (name[1] ?? name[0]) : name;
	if (typeof first !== "string" || !first.trim()) return [];
	const typed: Typed = { name: first.trim(), count };
	if (Number(hp) > 0) typed.hp = Number(hp);
	if (Number(ac) > 0) typed.ac = Number(ac);
	return [typed];
}

/** "3" is three, and "1d4" is rolled. */
function howMany(count: string): number {
	const dice = /^(\d+)d(\d+)\s*(?:\+\s*(\d+))?$/i.exec(count.trim());
	if (!dice) return Math.min(50, Math.max(1, Math.round(Number(count)) || 1));
	let sum = Number(dice[3] ?? 0);
	for (let i = 0; i < Math.min(20, Number(dice[1])); i++) sum += 1 + Math.floor(Math.random() * Number(dice[2]));
	return Math.max(1, sum);
}
