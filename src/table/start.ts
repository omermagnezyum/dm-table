/*
 * The start of a map: the way the DM prepared it. A reset goes back there.
 *
 * The game is on a map while there's a fight on it, or while the players can see it. The first step of that game writes
 * down how the map was. The DM may go on without a fight or a second screen, so whatever follows is part of the game too,
 * until the map is left alone for a few hours. After that, the DM is preparing it again.
 */
import { squaresOn } from "../geometry/grid";
import * as fog from "./fog";
import type { BattleMap, Creature, MapState, Start } from "./types";

type Creatures = Record<string, Creature>;

/** A map that's left alone for this long isn't played on any more. */
const PAUSE = 3 * 60 * 60 * 1000;

/** How a map is right now. */
export const stateOf = ({ tokens, areas, fog }: BattleMap, creatures: Creatures): MapState =>
	structuredClone({
		tokens: tokens.map((token) => ({ ...token, hidden: creatures[token.creature]?.hidden })),
		creatures: tokens.flatMap((token) => creatures[token.creature] ?? []),
		areas,
		fog,
	});

/** Keeps the start right after a change. `before` is how the map was until then, `live` means that the game is on there. */
export function follow(map: BattleMap, before: MapState, live: boolean, creatures: Creatures): void {
	const { start } = map;
	const played = Date.now();
	if (live) {
		map.start = { ...(start ?? before), played };
		return;
	}
	const now = stateOf(map, creatures);
	if (!start || same(before, now)) return;
	if (played - start.played > PAUSE) prepare(map, start, before, now);
	else map.start = { ...withNewcomers(start, before, now), played };
}

/** Would a reset change anything on this map? */
export function hasChanged(map: BattleMap, creatures: Creatures): boolean {
	const look = ({ tokens, areas, fog }: MapState) => [tokens.map((token) => JSON.stringify(token)).sort(), areas, fog];
	return !!map.start && !same(look(stateOf(map, creatures)), look(map.start));
}

/** The fight is over, and the DM puts somebody on the map: that could be for the next game, so they stay. */
function withNewcomers(start: Start, before: MapState, now: MapState): Start {
	const isNew = (id: string) => !before.tokens.some((token) => token.creature === id) && !start.tokens.some((token) => token.creature === id);
	return {
		...start,
		tokens: [...start.tokens, ...now.tokens.filter((token) => isNew(token.creature))],
		creatures: [...start.creatures, ...now.creatures.filter((creature) => isNew(creature.id))],
	};
}

/** Does to the start what the DM just did to the map. */
function prepare(map: BattleMap, start: Start, before: MapState, now: MapState): void {
	start.tokens = merge(start.tokens, before.tokens, now.tokens, (token) => token.creature);
	start.creatures = merge(start.creatures, before.creatures, now.creatures, (creature) => creature.id);
	start.areas = merge(start.areas, before.areas, now.areas, (area) => area.id);
	if (before.fog.on !== now.fog.on) start.fog.on = now.fog.on;
	if (before.fog.sight !== now.fog.sight) start.fog.sight = now.fog.sight;
	if (before.fog.squares === now.fog.squares) return;
	const { columns, rows } = squaresOn(map);
	const read = (state: MapState) => fog.read(state.fog.squares, columns * rows);
	const [was, squares] = [read(before), read(start)];
	read(now).forEach((square, i) => square !== was[i] && (squares[i] = square));
	start.fog.squares = fog.write(squares);
}

/** What's new or different since `before` goes into the list too, and what's gone leaves it. */
function merge<T>(list: T[], before: T[], now: T[], key: (item: T) => string): T[] {
	const was = new Map(before.map((item) => [key(item), item]));
	const changed = now.filter((item) => !same(item, was.get(key(item))));
	const gone = before.filter((item) => !now.some((other) => key(other) === key(item)));
	const old = new Set([...changed, ...gone].map(key));
	return [...list.filter((item) => !old.has(key(item))), ...changed];
}

/** Puts a map back to its start, with everybody who was there. The fog closes, except where the DM opened it by hand. */
export function restore(map: BattleMap, creatures: Creatures): void {
	const { start } = map;
	if (start) {
		// Somebody who has left the party stays away
		for (const creature of start.creatures) if (creature.side !== "party") creatures[creature.id] ??= creature;
		map.tokens = [];
		for (const { hidden, ...token } of start.tokens) {
			const creature = creatures[token.creature];
			if (!creature) continue;
			creature.hidden = hidden;
			map.tokens.push(token);
		}
		map.areas = start.areas;
		map.fog = start.fog;
		delete map.start;
	}
	const { columns, rows } = squaresOn(map);
	map.fog.squares = fog.write(fog.forget(fog.read(map.fog.squares, columns * rows)));
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
