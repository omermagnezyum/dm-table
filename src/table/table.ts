/*
 * The table: what's going on in the game right now. Everything that shows something (the map, the side panel, the
 * players' screen and their page) listens to it, and every change goes through change().
 */
import { squaresOn } from "../geometry/grid";
import { landing } from "../geometry/place";
import { numberThem } from "./creatures";
import { leave } from "./fight";
import * as fog from "./fog";
import { follow, restore, stateOf } from "./start";
import type { BattleMap, Box, Creature, Grid, Point, TableData, Token } from "./types";

const STEPS_BACK = 40;

export class Table {
	data: TableData;
	/** The map in the map tab. The players may be looking at another one. */
	open = "";
	/** Goes up when all the data is replaced, by undo for example: whatever was drawn before then holds on to old objects. */
	era = 0;
	/** Is their screen open, or is a player on their page? The plugin fills this in. */
	watched: () => boolean = () => false;
	private listeners = new Set<() => void>();
	private past: string[] = [];
	private future: string[] = [];

	constructor(
		data: TableData,
		/** A square is this many feet. */
		readonly feetPerSquare: () => number,
	) {
		this.data = data;
	}

	/** Calls `listener` after every change. Gives back a function that stops it. */
	listen(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Changes something, and tells everyone who's listening. The DM can take it back. */
	change(edit: (data: TableData) => void): void {
		this.remember();
		const { creatures, maps } = this.data;
		const before = Object.values(maps).map((map) => ({ map, grid: map.grid, state: stateOf(map, creatures), live: this.isLive(map) }));
		edit(this.data);
		for (const { map, grid, state, live } of before) {
			// Other squares are no other start: see regrid()
			if (maps[map.path] === map && map.grid === grid) follow(map, state, live || this.isLive(map), creatures);
		}
		this.tell();
	}

	/** The same for things that nobody would want to take back, like what's on the players' screen. */
	set(edit: (data: TableData) => void): void {
		edit(this.data);
		this.tell();
	}

	/** Puts a step in the list of things to take back. Only needed for a change in several parts, like dragging. */
	remember(): void {
		this.past.push(this.snapshot());
		if (this.past.length > STEPS_BACK) this.past.shift();
		this.future = [];
	}

	tell(): void {
		for (const listener of [...this.listeners]) listener();
	}

	get canUndo(): boolean {
		return this.past.length > 0;
	}

	undo(): void {
		this.goTo(this.past, this.future);
	}

	redo(): void {
		this.goTo(this.future, this.past);
	}

	/** Swaps the data for other data, like the file that Obsidian Sync brought in. */
	replace(data: Partial<TableData>): void {
		Object.assign(this.data, data);
		this.era++;
		this.tell();
	}

	/** Goes back to data from earlier, and forgets the steps in between. */
	rewind(data: TableData): void {
		this.past = [];
		this.future = [];
		this.replace(data);
	}

	private goTo(from: string[], to: string[]): void {
		const step = from.pop();
		if (!step) return;
		to.push(this.snapshot());
		this.replace(JSON.parse(step) as Partial<TableData>);
	}

	/** The stage isn't part of it: taking back a step shouldn't change what the players look at. */
	private snapshot(): string {
		const { creatures, maps, fight } = this.data;
		return JSON.stringify({ creatures, maps, fight });
	}

	/* Who's in the game */

	creature(id: string): Creature | undefined {
		return this.data.creatures[id];
	}

	get party(): Creature[] {
		return Object.values(this.data.creatures).filter((creature) => creature.side === "party");
	}

	/** Everyone on a map, with where they stand. */
	on(map: BattleMap): { token: Token; creature: Creature }[] {
		return map.tokens.flatMap((token) => {
			const creature = this.creature(token.creature);
			return creature ? [{ token, creature }] : [];
		});
	}

	/** Takes creatures out of the game: off every map and out of the fight. */
	forget(ids: string[]): void {
		for (const map of Object.values(this.data.maps)) map.tokens = map.tokens.filter((token) => !ids.includes(token.creature));
		if (this.data.fight) leave(this.data.fight, ids);
		for (const id of ids) delete this.data.creatures[id];
	}

	/** Forgets monsters that are on no map and in no fight, so the saved file doesn't fill up. */
	tidy(): void {
		const used = new Set<string>();
		for (const map of Object.values(this.data.maps)) for (const token of map.tokens) used.add(token.creature);
		for (const turn of this.data.fight?.turns ?? []) for (const id of turn.creatures) used.add(id);
		for (const [id, creature] of Object.entries(this.data.creatures)) {
			if (creature.side !== "party" && !used.has(id)) delete this.data.creatures[id];
		}
	}

	/* Starting over */

	/** Is there a fight on this map, or can the players see it? */
	isLive({ path }: BattleMap): boolean {
		const { fight, stage } = this.data;
		return fight?.map === path || (this.watched() && stage.show === "map" && stage.path === path);
	}

	/**
	 * Back to the start: the maps as the DM prepared them, or everybody healthy and no fight, or both.
	 * Not with change(), because this is neither play nor preparation.
	 */
	reset(what: { maps: boolean; fight: boolean }): void {
		this.remember();
		const { creatures } = this.data;
		const maps = what.maps ? Object.values(this.data.maps) : [];
		for (const map of maps) restore(map, creatures);
		if (what.fight) {
			this.data.fight = null;
			for (const creature of Object.values(creatures)) Object.assign(creature, { hp: creature.maxHp, conditions: [] });
		}
		for (const map of maps) this.settle(map);
		this.tidy();
		this.tell();
	}

	/** Gives everybody squares of their own, in case somebody else was put there since. */
	private settle(map: BattleMap): void {
		const { tokens } = map;
		map.tokens = [];
		for (const token of tokens) {
			map.tokens.push(token);
			Object.assign(token, this.landingOf(map, token.creature, token, () => true));
		}
		this.look(map);
	}

	/* The map that's open */

	get map(): BattleMap | undefined {
		return this.data.maps[this.open];
	}

	/** Takes creatures into the game, with a number if somebody here has the same name. */
	enlist(creatures: Creature[], map = this.map): void {
		const { fight } = this.data;
		const here = new Set([...(map?.tokens ?? []).map((token) => token.creature), ...(fight?.turns ?? []).flatMap((turn) => turn.creatures)]);
		const strangers = creatures.filter((creature) => !this.data.creatures[creature.id]);
		numberThem(strangers, [...here].flatMap((id) => this.creature(id) ?? []));
		for (const creature of strangers) this.data.creatures[creature.id] = creature;
	}

	/** Puts creatures on a map, near a place, each on a square of their own. */
	place(map: BattleMap, creatures: Creature[], near: Point): void {
		const newcomers = creatures.filter((creature) => !map.tokens.some((token) => token.creature === creature.id));
		this.enlist(newcomers, map);
		const { columns, rows } = squaresOn(map);
		const across = Math.ceil(Math.sqrt(newcomers.length));
		newcomers.forEach((creature, i) => {
			const x = near.x + ((i % across) - (across - 1) / 2) * creature.size - creature.size / 2;
			const y = near.y + (Math.floor(i / across) - (across - 1) / 2) * creature.size - creature.size / 2;
			map.tokens.push({ creature: creature.id, ...landing(x, y, creature.size, this.boxes(map), columns, rows) });
		});
		this.look(map);
	}

	/**
	 * Moves tokens to where they were let go, or to the nearest free squares.
	 * `solid` tells who's in the way. For a player that's only whoever they can see.
	 */
	move(map: BattleMap, moves: Record<string, Point>, solid: (id: string) => boolean = () => true): void {
		const moving = Object.keys(moves);
		const landed: string[] = [];
		for (const id of moving) {
			const token = map.tokens.find((one) => one.creature === id);
			if (!token) continue;
			Object.assign(token, this.landingOf(map, id, moves[id]!, (other) => solid(other) && (!moving.includes(other) || landed.includes(other))));
			landed.push(id);
		}
		this.look(map);
	}

	/** Where somebody would come down. */
	landingOf(map: BattleMap, id: string, to: Point, solid: (id: string) => boolean): Point {
		const { columns, rows } = squaresOn(map);
		const inTheWay = this.boxes(map, (other) => other !== id && solid(other));
		return landing(to.x, to.y, this.creature(id)?.size ?? 1, inTheWay, columns, rows);
	}

	/** The squares that are taken. Whoever is out of the fight can be walked over. */
	private boxes(map: BattleMap, counts: (id: string) => boolean = () => true): Box[] {
		return this.on(map)
			.filter(({ creature }) => counts(creature.id) && !(creature.side !== "party" && creature.hp === 0))
			.map(({ token, creature }) => ({ x: token.x, y: token.y, width: Math.max(1, creature.size), height: Math.max(1, creature.size) }));
	}

	/* The fog */

	squares(map: BattleMap): fog.Squares {
		const { columns, rows } = squaresOn(map);
		return fog.read(map.fog.squares, columns * rows);
	}

	/** Opens the fog around the party. */
	look(map: BattleMap): void {
		if (!map.fog.on || !map.fog.sight) return;
		const { columns } = squaresOn(map);
		const squares = this.squares(map);
		let opened = false;
		for (const { token, creature } of this.on(map)) {
			if (creature.side !== "party") continue;
			if (fog.look(squares, columns, token, creature.size, map.fog.sight / this.feetPerSquare())) opened = true;
		}
		if (opened) map.fog.squares = fog.write(squares);
	}

	/** Gives a map other squares. Everybody stays where they are on the picture. */
	regrid(map: BattleMap, grid: Grid): void {
		const { start } = map;
		const before = squaresOn(map);
		const was = map.grid;
		map.grid = grid;
		const after = squaresOn(map);
		const moved = <T extends Point>(p: T): T => ({ ...p, x: (was.x + p.x * was.size - grid.x) / grid.size, y: (was.y + p.y * was.size - grid.y) / grid.size });
		for (const state of start ? [map, start] : [map]) {
			state.areas = state.areas.map(moved);
			if (after.columns === before.columns && after.rows === before.rows) continue;
			const squares = fog.read(state.fog.squares, before.columns * before.rows);
			state.fog.squares = fog.write(fog.regrid(squares, before.columns, after.columns, after.rows));
		}
		if (start) start.tokens = start.tokens.map(moved);
		this.move(map, Object.fromEntries(map.tokens.map((token) => [token.creature, moved(token)])));
	}
}
