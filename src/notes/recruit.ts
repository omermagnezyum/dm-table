/* From what the DM typed to creatures that can go on a map. */
import type DmTable from "../main";
import { newCreature, type Typed } from "../table/creatures";
import type { Creature, Side } from "../table/types";
import { lookUp, lookUpCharacter } from "./stats";

export async function recruit(dm: DmTable, typed: Typed[], side: Side): Promise<Creature[]> {
	const creatures: Creature[] = [];
	for (const { name, count, hp, ac } of typed) {
		const found = side === "party" ? await lookUpCharacter(dm.app, name) : await lookUp(dm.app, name, dm.settings.edition);
		const stats = { ...found.stats, ...(hp ? { hp } : {}), ...(ac ? { ac } : {}) };
		for (let i = 0; i < Math.min(50, count); i++) creatures.push(newCreature(found.name, side, stats));
	}
	return creatures;
}
