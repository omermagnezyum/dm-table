/*
 * Makes src/notes/srd.ts: hit points, armor class, initiative bonus and size of the monsters in the System Reference
 * Documents 5.1 (2014) and 5.2.1 (2024). The numbers come from https://github.com/5e-bits/5e-database.
 *
 *   node scripts/srd.mjs path/to/5e-database
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const database = process.argv[2];
if (!database) throw new Error("Where is 5e-database? node scripts/srd.mjs path/to/5e-database");

function table(year) {
	const monsters = JSON.parse(readFileSync(join(database, `src/${year}/en/5e-SRD-Monsters.json`), "utf8"));
	const lines = new Map();
	for (const monster of monsters) {
		checkHitPoints(monster);
		// "Werewolf, Human Form" is what people mean by "werewolf"
		const name = monster.name.replace(/, (Human|Vampire) Form$/, "");
		const bonus = Math.floor((monster.dexterity - 10) / 2);
		lines.set(name, [name, monster.hit_points, armorClass(monster), bonus, monster.size[0]].join("|"));
	}
	return [...lines.values()].sort((a, b) => a.localeCompare(b, "en"));
}

/** With its armor and shield, but without a spell or a condition. */
function armorClass(monster) {
	const worn = monster.armor_class.filter(({ type }) => type !== "condition" && type !== "spell");
	return Math.max(...worn.map(({ value }) => value));
}

/** The average of its dice has to give its hit points. If it doesn't, one of the two is wrong. */
function checkHitPoints({ name, hit_points, hit_points_roll }) {
	const [, dice, sides, sign, more] = hit_points_roll.match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/) ?? [];
	const average = Math.floor((dice * (Number(sides) + 1)) / 2) + (more ? Number(sign + more) : 0);
	if (average !== hit_points) throw new Error(`${name}: ${hit_points_roll} isn't ${hit_points}`);
}

const list = (lines) => `\`\n${lines.join("\n")}\n\``;

writeFileSync(
	new URL("../src/notes/srd.ts", import.meta.url),
	`/*
 * Made by scripts/srd.mjs. Don't edit it by hand.
 *
 * Name, hit points, armor class, initiative bonus and size of every monster in the System Reference Documents.
 *
 * This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and
 * available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative
 * Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
 *
 * This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC,
 * available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
 * International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
 */

export const SRD_2014 = ${list(table(2014))};

export const SRD_2024 = ${list(table(2024))};
`,
);
