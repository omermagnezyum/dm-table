/*
 * What gets drawn. The DM's map and the players' see the same table in two ways, and this file is the only place that
 * decides what the players may know: whatever playersView() leaves out never reaches their screen or their page.
 */
import { squaresIn } from "../geometry/areas";
import { squaresOn } from "../geometry/grid";
import { fullName, isDown } from "./creatures";
import { canAct, timeLeft, upcoming } from "./fight";
import { known } from "./fog";
import type { Table } from "./table";
import type { Area, BattleMap, Box, Creature, Side } from "./types";

/** A token as it's drawn. */
export interface TokenView {
	id: string;
	x: number;
	y: number;
	size: number;
	side: Side;
	color: string;
	/** What's in the circle when there's no picture. */
	letters: string;
	number?: number;
	/** Written below it. */
	name?: string;
	picture?: string;
	conditions: string[];
	/** It's this one's turn. */
	up?: boolean;
	/** Out of the fight. */
	down?: boolean;
	/** The players don't see it. */
	hidden?: boolean;
	/** From 0 to 1. Only the DM gets it. */
	health?: number;
}

/** A map as it's drawn. */
export interface MapView {
	/** Another map has another id. */
	id: string;
	columns: number;
	rows: number;
	feetPerSquare: number;
	showGrid: boolean;
	tokens: TokenView[];
	areas: Area[];
	/** 1 for every square the party knows, row by row. Missing when there's no fog. */
	known?: Uint8Array;
	/** The part to show, if the DM picked one. */
	frame?: Box;
}

export interface TurnView {
	name: string;
	/** The character whose turn it is, when it's a player's. */
	character?: string;
}

export interface FightView {
	round: number;
	/** Now, next, and the one after. */
	turns: TurnView[];
	/** Milliseconds left in this turn, and whether they're running out. */
	clock?: { left: number; running: boolean; of: number };
}

export interface PlayersView {
	show: "nothing" | "picture" | "map" | "faces";
	/** The picture, or the picture of the map. */
	path?: string;
	/** People side by side, without their names. */
	faces?: { path: string; speaks: boolean }[];
	map?: MapView;
	fight?: FightView;
}

/** Characters get a color each, in the order of the party. */
export const PARTY_COLORS = ["#4aa3ff", "#ff9f43", "#5ad17a", "#c98bff", "#ffd84a", "#4fd8d0", "#ff8fb8", "#b5c04a"];
const SIDE_COLORS: Record<Side, string> = { party: "#4aa3ff", foe: "#e5484d", other: "#c9c2b2" };

export function colorOf(creature: Creature, party: Creature[]): string {
	const at = party.findIndex((one) => one.id === creature.id);
	return at < 0 ? SIDE_COLORS[creature.side] : PARTY_COLORS[at % PARTY_COLORS.length]!;
}

/** "Asha" is As, "Old Maud" is OM. */
export function letters(name: string): string {
	const words = name.split(/[\s-]+/).filter(Boolean);
	return words.length > 1 ? words[0]!.charAt(0) + words[1]!.charAt(0) : name.slice(0, 2);
}

/** A map the way the DM sees it: everything. */
export function dmView(table: Table, map: BattleMap): MapView {
	const { fight } = table.data;
	const party = table.party;
	const now = fight?.round ? fight.turns.find((turn) => turn.id === fight.now)?.creatures : undefined;
	return {
		id: map.path,
		...squaresOn(map),
		feetPerSquare: table.feetPerSquare(),
		showGrid: map.showGrid,
		areas: map.areas,
		known: map.fog.on ? table.squares(map).map((square) => (known(square) ? 1 : 0)) : undefined,
		tokens: table.on(map).map(({ token, creature }) => ({
			id: creature.id,
			x: token.x,
			y: token.y,
			size: creature.size,
			side: creature.side,
			color: colorOf(creature, party),
			letters: letters(creature.name),
			number: creature.number,
			name: fullName(creature),
			picture: creature.picture,
			conditions: creature.conditions,
			up: now?.includes(creature.id) || undefined,
			down: isDown(creature) || undefined,
			hidden: creature.hidden,
			health: creature.maxHp ? (creature.hp ?? 0) / creature.maxHp : undefined,
		})),
	};
}

/** What the players may see: nobody who's hidden or in the fog, and no hit points. On the map, monsters have no name. */
export function playersView(table: Table): PlayersView {
	const { stage, dark } = table.data;
	const fight = fightForPlayers(table);
	if (dark || stage.show === "nothing") return { show: "nothing", fight };
	if (stage.show === "picture") return { show: "picture", path: stage.path, fight };
	if (stage.show === "faces") return { show: "faces", faces: stage.faces.map(({ path }) => ({ path, speaks: path === stage.speaker })), fight };
	const map = table.data.maps[stage.path];
	if (!map) return { show: "nothing", fight };
	const all = dmView(table, map);
	if (map.frame) all.known = within(map.frame, all);
	const seen = all.tokens.filter((token) => !token.hidden && !token.down && inSight(token, all));
	return {
		show: "map",
		path: map.path,
		fight,
		map: {
			...all,
			frame: map.frame,
			areas: all.areas.filter((area) => (area.on ? seen.some((token) => token.id === area.on) : areaInSight(area, all))),
			tokens: seen.map(({ hidden, down, health, ...token }) => ({ ...token, name: token.side === "party" ? token.name : undefined })),
		},
	};
}

/** What's outside the part that the DM picked is as dark as the fog. */
function within(frame: Box, { known, columns, rows }: MapView): Uint8Array {
	const inside = (x: number, y: number) => x >= frame.x && y >= frame.y && x < frame.x + frame.width && y < frame.y + frame.height;
	return Uint8Array.from({ length: columns * rows }, (_, i) => (inside(i % columns, Math.floor(i / columns)) && (!known || known[i]) ? 1 : 0));
}

/** Is any part of it on a square they know? */
export function inSight(token: Pick<TokenView, "x" | "y" | "size">, map: Pick<MapView, "known" | "columns" | "rows">): boolean {
	if (!map.known) return true;
	const side = Math.max(1, token.size);
	for (let y = Math.floor(token.y); y < token.y + side; y++) {
		for (let x = Math.floor(token.x); x < token.x + side; x++) {
			if (x >= 0 && x < map.columns && map.known[y * map.columns + x]) return true;
		}
	}
	return false;
}

/** Does it touch a square they know? */
function areaInSight(area: Area, map: MapView): boolean {
	const { known, columns, rows, feetPerSquare } = map;
	return !known || squaresIn(area, columns, rows, feetPerSquare).some(({ x, y }) => known[y * columns + x]);
}

/** The turn order for the players: without whoever they can't see. */
function fightForPlayers(table: Table): FightView | undefined {
	const { fight, creatures, stage, maps } = table.data;
	if (!fight?.round) return undefined;
	const map = stage.show === "map" ? maps[stage.path] : undefined;
	const view = map && dmView(table, map);
	const unseen = (id: string): boolean => {
		const token = view?.tokens.find((one) => one.id === id);
		return !!creatures[id]?.hidden || (!!token && !!view && token.side !== "party" && !inSight(token, view));
	};
	const turns = upcoming(fight, creatures, Infinity)
		.filter((turn) => canAct(turn, creatures) && turn.creatures.some((id) => !unseen(id)))
		.slice(0, 3)
		.map((turn): TurnView => {
			const first = creatures[turn.creatures.find((id) => !unseen(id)) ?? ""];
			if (!first) return { name: "" };
			const name = turn.creatures.length > 1 ? first.name : fullName(first);
			return first.side === "party" ? { name, character: first.id } : { name };
		});
	const { clock } = fight;
	return {
		round: fight.round,
		turns,
		clock: clock ? { left: timeLeft(clock), running: clock.ends !== null, of: clock.seconds * 1000 } : undefined,
	};
}
