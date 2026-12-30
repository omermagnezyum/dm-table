/*
 * What's on the table. Everything here is plain data: it's saved as JSON, and nothing in src/table knows about
 * Obsidian or about the screen.
 *
 * Places on a map are counted in squares from its top left corner, so { x: 2, y: 0 } is the third square of the first row.
 */

/** A place on a map, in squares. */
export interface Point {
	x: number;
	y: number;
}

/** A piece of a map, in squares. */
export interface Box extends Point {
	width: number;
	height: number;
}

export type Side = "party" | "foe" | "other";

/** Anyone in the game: a player's character, a monster, or somebody else. */
export interface Creature {
	id: string;
	name: string;
	/** Tells apart several with the same name. */
	number?: number;
	side: Side;
	/** Squares across: 1 for Medium, 2 for Large, 3 for Huge, 4 for Gargantuan. */
	size: number;
	/** Hit points. Missing when nobody has written them down. */
	hp?: number;
	maxHp?: number;
	ac?: number;
	/** What it adds to initiative. */
	initiative?: number;
	/** The path of its picture in the vault. */
	picture?: string;
	conditions: string[];
	/** Only the DM sees it. */
	hidden?: boolean;
}

/** Where a creature stands on a map: its top left square. */
export interface Token extends Point {
	creature: string;
}

/** How the squares lie on the picture of a map, in pixels of that picture. */
export interface Grid {
	/** The side of one square. */
	size: number;
	/** Where the first square starts: 0, or less when the picture cuts it off. */
	x: number;
	y: number;
}

export type AreaShape = "circle" | "cone" | "line" | "square";

/** The area of a spell, or of anything else with a size. */
export interface Area extends Point {
	id: string;
	shape: AreaShape;
	/** In feet: a circle's radius, a cone's or a line's length, a square's side. */
	feet: number;
	/** Where a cone or a line points, in radians. */
	angle: number;
	color: string;
	/** The player's character who put it there. Missing when it's the DM's. */
	owner?: string;
	/** Whoever is in the middle of it. It goes where they go, and is measured from their edge. */
	on?: string;
}

export interface Fog {
	on: boolean;
	/** How far the party sees, in feet. */
	sight: number;
	/** What they know of every square: see fog.ts. */
	squares: string;
}

/** What a reset can bring back. */
export interface MapState {
	tokens: (Token & Pick<Creature, "hidden">)[];
	/** Copies of everybody on the map. Whoever is taken off during the game comes back from here. */
	creatures: Creature[];
	areas: Area[];
	fog: Fog;
}

/** How a map was before the game came to it. */
export interface Start extends MapState {
	/** When the game last changed something on the map, in milliseconds since 1970. */
	played: number;
}

/** A picture you can play on. */
export interface BattleMap {
	/** The path of its picture in the vault. It's also the map's name in the list of maps. */
	path: string;
	/** The size of the picture, in pixels. */
	width: number;
	height: number;
	grid: Grid;
	showGrid: boolean;
	tokens: Token[];
	areas: Area[];
	fog: Fog;
	/** The part the players' screen shows. The whole map when it's missing. */
	frame?: Box;
	/** What a reset goes back to: see start.ts. Missing as long as the map is the way the DM prepared it. */
	start?: Start;
}

/** One place in the turn order: a character, or monsters that share a turn. */
export interface Turn {
	id: string;
	creatures: string[];
	/** Null until it's rolled. */
	initiative: number | null;
}

/** How long a turn may take. */
export interface Clock {
	seconds: number;
	/** When time is up, in milliseconds since 1970. Null while it stands still. */
	ends: number | null;
	/** Milliseconds that were left when it was stopped. */
	left: number;
}

export interface Fight {
	/** 0 while initiative is being rolled. */
	round: number;
	/** The id of the turn that's going on. */
	now: string;
	turns: Turn[];
	clock: Clock | null;
	/** The path of the map it's on, if there is one. */
	map?: string;
}

/** Somebody the party is talking to. `name` is for the DM only. */
export interface Face {
	name: string;
	/** The path of their picture in the vault. Nobody is there twice, so it also tells one from the other. */
	path: string;
}

/** What the players look at, on their screen and on their own page. */
export type Stage =
	| { show: "nothing" }
	| { show: "picture"; path: string }
	| { show: "map"; path: string }
	/** People side by side. `speaker` is the path of whoever is talking, `before` is what comes back when they're gone. */
	| { show: "faces"; faces: Face[]; speaker: string; before: Exclude<Stage, { show: "faces" }> };

/** Everything that's saved about the game. */
export interface TableData {
	creatures: Record<string, Creature>;
	maps: Record<string, BattleMap>;
	fight: Fight | null;
	stage: Stage;
	/** A black screen, while the stage stays as it is. */
	dark: boolean;
}

export const emptyTable = (): TableData => ({ creatures: {}, maps: {}, fight: null, stage: { show: "nothing" }, dark: false });
