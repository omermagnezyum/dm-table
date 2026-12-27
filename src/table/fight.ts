/* The turn order. */
import { isDown, newId } from "./creatures";
import type { Clock, Creature, Fight, Turn } from "./types";

type Creatures = Record<string, Creature>;

export const roll = (sides: number): number => Math.floor(Math.random() * sides) + 1;

/** Initiative is rolled for monsters. The players roll their own. */
const rollFor = (creature: Creature): number | null => (creature.side === "party" ? null : roll(20) + (creature.initiative ?? 0));

/** A fight between these creatures, waiting for the players' initiative. `map` is the path of the map it's on. */
export function gather(creatures: Creature[], sharedTurns: boolean, map?: string): Fight {
	const fight: Fight = { round: 0, now: "", turns: [], clock: null, map };
	join(fight, creatures, sharedTurns);
	return fight;
}

/** Adds creatures to a fight. Monsters with the same name share a turn if the DM wants that. */
export function join(fight: Fight, creatures: Creature[], sharedTurns: boolean): void {
	const kinds = new Map<string, Turn>();
	for (const creature of creatures) {
		if (fight.turns.some((turn) => turn.creatures.includes(creature.id))) continue;
		const kind = sharedTurns && creature.side !== "party" ? `${creature.side} ${creature.name}` : creature.id;
		const shared = kinds.get(kind);
		if (shared) {
			shared.creatures.push(creature.id);
			continue;
		}
		const turn: Turn = { id: newId(), creatures: [creature.id], initiative: rollFor(creature) };
		kinds.set(kind, turn);
		const place = fight.round ? fight.turns.findIndex((other) => (other.initiative ?? 0) < (turn.initiative ?? 0)) : -1;
		fight.turns.splice(place < 0 ? fight.turns.length : place, 0, turn);
	}
}

/** Everybody has rolled: highest first. On a tie, whoever adds more goes first, then the party. */
export function begin(fight: Fight, creatures: Creatures): void {
	const bonus = (turn: Turn) => creatures[turn.creatures[0] ?? ""]?.initiative ?? 0;
	const party = (turn: Turn) => (creatures[turn.creatures[0] ?? ""]?.side === "party" ? 1 : 0);
	fight.turns.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0) || bonus(b) - bonus(a) || party(b) - party(a));
	fight.round = 1;
	fight.now = fight.turns.find((turn) => canAct(turn, creatures))?.id ?? fight.turns[0]?.id ?? "";
}

/** Is there anyone left to take this turn? */
export const canAct = (turn: Turn, creatures: Creatures): boolean =>
	turn.creatures.some((id) => {
		const creature = creatures[id];
		return creature && !isDown(creature);
	});

/** Goes to the next turn, or back to the one before. Turns of the fallen are skipped. */
export function pass(fight: Fight, creatures: Creatures, by: 1 | -1 = 1): void {
	const count = fight.turns.length;
	let at = fight.turns.findIndex((turn) => turn.id === fight.now);
	if (!count || at < 0) return;
	for (let tries = 0; tries < count; tries++) {
		if (by < 0 && at === 0 && fight.round === 1) return;
		at += by;
		if (at === count) {
			at = 0;
			fight.round++;
		} else if (at < 0) {
			at = count - 1;
			fight.round--;
		}
		if (canAct(fight.turns[at]!, creatures)) break;
	}
	fight.now = fight.turns[at]!.id;
	rewind(fight);
}

/** The turn that's going on and the two after it. */
export function upcoming(fight: Fight, creatures: Creatures, count = 3): Turn[] {
	const standing = fight.turns.filter((turn) => turn.id === fight.now || canAct(turn, creatures));
	const at = standing.findIndex((turn) => turn.id === fight.now);
	return at < 0 ? [] : standing.map((_, i) => standing[(at + i) % standing.length]!).slice(0, count);
}

/**
 * Puts a turn somewhere else in the order, by hand. Its initiative follows when it no longer fits between its neighbours.
 * If it's up and moves away, the next one in line is up instead.
 */
export function reorder(fight: Fight, from: number, to: number): void {
	const [turn] = fight.turns.splice(from, 1);
	if (!turn) return;
	if (fight.round && turn.id === fight.now && to > from) fight.now = fight.turns[from]?.id ?? turn.id;
	fight.turns.splice(to, 0, turn);
	const above = fight.turns[to - 1]?.initiative ?? Infinity;
	const below = fight.turns[to + 1]?.initiative ?? -Infinity;
	const own = turn.initiative ?? 0;
	if (own > above) turn.initiative = above;
	else if (own < below) turn.initiative = below;
}

/** Takes creatures out of the fight. */
export function leave(fight: Fight, ids: string[]): void {
	const at = fight.turns.findIndex((turn) => turn.id === fight.now);
	for (const turn of fight.turns) turn.creatures = turn.creatures.filter((id) => !ids.includes(id));
	const next = [...fight.turns.slice(at), ...fight.turns.slice(0, Math.max(0, at))].find((turn) => turn.creatures.length);
	fight.now = fight.round ? (next?.id ?? "") : "";
	fight.turns = fight.turns.filter((turn) => turn.creatures.length);
}

/* The clock: how much of this turn is left. */

export const newClock = (seconds: number): Clock => ({ seconds, ends: Date.now() + seconds * 1000, left: seconds * 1000 });

/** Starts the clock again for a new turn. */
export function rewind(fight: Fight): void {
	if (fight.clock) fight.clock = newClock(fight.clock.seconds);
}

export const timeLeft = (clock: Clock, now = Date.now()): number => Math.max(0, clock.ends === null ? clock.left : clock.ends - now);

export function pauseClock(clock: Clock): void {
	if (clock.ends === null) clock.ends = Date.now() + clock.left;
	else {
		clock.left = timeLeft(clock);
		clock.ends = null;
	}
}
