/* Creatures: reading what the DM typed, counting namesakes, hit points and conditions. */
import type { Creature, Side } from "./types";

/** What the DM typed for one kind of creature: "3 goblins 7hp". */
export interface Typed {
	name: string;
	count: number;
	hp?: number;
	ac?: number;
}

/** "3 goblins 7hp, ogre" is three goblins with 7 hit points each, and an ogre. */
export function readTyped(text: string): Typed[] {
	return text
		.split(/[,;\n]|\band\b/i)
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			const typed: Typed = { name: part, count: 1 };
			typed.name = typed.name
				.replace(/\b(\d+)\s*hp\b|\bhp\s*:?\s*(\d+)\b/i, (_, a: string, b: string) => ((typed.hp = Number(a ?? b)), ""))
				.replace(/\bac\s*:?\s*(\d+)\b/i, (_, a: string) => ((typed.ac = Number(a)), ""))
				.replace(/^(\d{1,2})\s*x?\s+|\s+x\s*(\d{1,2})\s*$/i, (_, a: string, b: string) => ((typed.count = Math.max(1, Number(a ?? b))), ""))
				.replace(/\s+/g, " ")
				.replace(/^[\s()-]+|[\s()-]+$/g, "");
			return typed;
		})
		.filter((typed) => typed.name);
}

/** What a plural could stand for, the word itself first: "wolves" may be a wolf, and "harpies" a harpy. */
export function singulars(name: string): string[] {
	const forms = [name];
	if (/ves$/i.test(name)) forms.push(name.replace(/ves$/i, "f"));
	if (/ies$/i.test(name)) forms.push(name.replace(/ies$/i, "y"));
	if (/men$/i.test(name)) forms.push(name.replace(/men$/i, "man"));
	if (/(s|x|z|ch|sh)es$/i.test(name)) forms.push(name.replace(/es$/i, ""));
	if (/[^s]s$/i.test(name)) forms.push(name.replace(/s$/i, ""));
	return forms;
}

/** "goblin boss" becomes "Goblin Boss". A name with capitals of its own stays as it is. */
export const titled = (name: string): string =>
	name === name.toLowerCase() ? name.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase()) : name;

/** Eight letters that nobody can guess anything from: players get to see them. */
export function newId(): string {
	const letters = "abcdefghijklmnopqrstuvwxyz234567";
	return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => letters[byte % 32]).join("");
}

export function newCreature(name: string, side: Side, more: Partial<Creature> = {}): Creature {
	const creature: Creature = { id: newId(), name, side, size: 1, conditions: [], ...more };
	if (creature.maxHp === undefined && creature.hp !== undefined) creature.maxHp = creature.hp;
	if (creature.hp === undefined && creature.maxHp !== undefined) creature.hp = creature.maxHp;
	return creature;
}

/** Gives a number to everyone who shares a name with somebody else: "Goblin 1", "Goblin 2". */
export function numberThem(newcomers: Creature[], here: Creature[]): void {
	const everyone = [...here, ...newcomers];
	for (const creature of newcomers) {
		const namesakes = everyone.filter((other) => other.side !== "party" && other.name === creature.name);
		if (namesakes.length < 2) continue;
		for (const one of namesakes) one.number ??= lowestFree(namesakes.map((other) => other.number));
	}
}

function lowestFree(used: (number | undefined)[]): number {
	let number = 1;
	while (used.includes(number)) number++;
	return number;
}

/** Its name, with its number if it has one: "Goblin 2". */
export const fullName = (creature: Creature): string => (creature.number ? `${creature.name} ${creature.number}` : creature.name);

/** Damage takes hit points away, healing (less than 0) gives them back. Never below 0 or above the most it has. */
export function hurt(creature: Creature, damage: number): void {
	if (creature.hp === undefined) return;
	const most = creature.maxHp ?? Infinity;
	creature.hp = Math.min(most, Math.max(0, creature.hp - damage));
}

/** Out of the fight: a monster with no hit points left. A character isn't: they roll death saves. */
export const isDown = (creature: Creature): boolean => creature.side !== "party" && creature.hp === 0;

/** The conditions in the menu, with the sign they get on the map. */
export const CONDITIONS: Record<string, string> = {
	Blinded: "🙈",
	Charmed: "💕",
	Concentrating: "🎯",
	Deafened: "🙉",
	Exhausted: "🥱",
	Frightened: "😱",
	Grappled: "✊",
	Incapacitated: "😵",
	Invisible: "👻",
	Paralyzed: "⚡",
	Petrified: "🗿",
	Poisoned: "🤢",
	Prone: "🔻",
	Restrained: "🕸️",
	Stunned: "💫",
	Unconscious: "💤",
};

export function toggleCondition(creature: Creature, condition: string): void {
	const at = creature.conditions.indexOf(condition);
	if (at < 0) creature.conditions.push(condition);
	else creature.conditions.splice(at, 1);
}
