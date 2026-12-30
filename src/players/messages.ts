/* What the DM's computer and a player's browser say to each other. Every message is one of these, as JSON. */
import type { Ruler } from "../draw/marks";
import type { Diagonals } from "../geometry/measure";
import type { Area, Point } from "../table/types";
import type { FightView, MapView } from "../table/view";

/** From a player. What they ask for is checked before anything happens. */
export type FromPlayer =
	/** The first message. `key` is the part of the link after the "#". */
	| { say: "hello"; key: string; character?: string }
	/** Who they play. Empty when they only watch. */
	| { say: "play"; character: string }
	| { say: "move"; x: number; y: number }
	| { say: "ruler"; line: Point[] | null; finished: boolean }
	| { say: "area"; area: Pick<Area, "shape" | "feet" | "angle" | "x" | "y"> | null; aroundMe?: boolean }
	| { say: "ping"; at: Point }
	/** Damage they took, or less than 0 for healing. */
	| { say: "hurt"; damage: number }
	| { say: "done" };

export interface PartyMember {
	id: string;
	name: string;
	color: string;
	picture?: string;
	/** Somebody is playing them already. */
	taken: boolean;
}

/** The map in square pieces, row by row. Null where the party has seen nothing. */
export interface Pieces {
	/** Squares along the side of a piece. */
	side: number;
	across: number;
	ids: (string | null)[];
}

/** To a player. Pictures are named by an id: the page loads them from /picture/<id>. */
export type ToPlayer =
	| { say: "party"; party: PartyMember[] }
	| {
			say: "view";
			show: "nothing" | "picture" | "map" | "faces";
			picture?: string;
			faces?: { picture: string; speaks: boolean }[];
			/** `known` is packed: see bits.ts. */
			map?: Omit<MapView, "known"> & { known?: string; pieces: Pieces };
			fight?: FightView;
			diagonals: Diagonals;
			/** About their own character. */
			me: { hp?: number; maxHp?: number; mayMove: boolean; mayPass: boolean; waiting?: string };
	  }
	| { say: "ruler"; who: string; ruler: Ruler | null }
	| { say: "ping"; at: Point; color: string; name?: string }
	/** Something they asked for can't be done. */
	| { say: "no"; why: string }
	/** The DM closed the page. */
	| { say: "bye" };
