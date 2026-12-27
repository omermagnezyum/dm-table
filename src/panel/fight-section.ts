import { setIcon } from "obsidian";
import type DmTable from "../main";
import { CONDITIONS, fullName, isDown, readTyped } from "../table/creatures";
import { begin, gather, leave, newClock, pass, pauseClock, reorder, timeLeft } from "../table/fight";
import type { Creature, Fight, Turn } from "../table/types";
import { conditionsMenu, hitPoints } from "../ui/creature-menus";
import { iconButton, later, redraw, textButton } from "../ui/dom";
import { startFight } from "../ui/scene-buttons";
import { isSorting, sortable } from "../ui/sortable";
import { heading, type Section } from "./panel";

/** The turn order: rolling, playing, and dragging it into another order. */
export class FightSection implements Section {
	/** The turn whose hit points and conditions are open. */
	private open = "";
	private list: HTMLElement | null = null;
	private clock: HTMLElement | null = null;

	constructor(
		private readonly el: HTMLElement,
		private readonly dm: DmTable,
	) {}

	update(): void {
		if (this.list && isSorting(this.list)) return;
		const { fight, maps } = this.dm.table.data;
		const order = fight?.turns.map((turn) => [turn.id, fight.round && turn.initiative, this.creatures(turn)]);
		const here = maps[this.dm.table.open]?.tokens.length ?? 0;
		redraw(this.el, [this.dm.table.era, fight?.round, fight?.now, order, this.open, !!fight?.clock, here, this.dm.table.party.length], () => {
			this.list = this.clock = null;
			if (!fight) this.drawStart();
			else if (!fight.round) this.drawRolling(fight);
			else this.drawFight(fight);
		});
		this.drawClock();
	}

	private creatures(turn: Turn): Creature[] {
		return turn.creatures.flatMap((id) => this.dm.table.creature(id) ?? []);
	}

	/* Before the fight */

	private drawStart(): void {
		const { dm } = this;
		heading(this.el, "Fight");
		const { map } = dm.table;
		const here = map ? dm.table.on(map).map(({ creature }) => creature) : [];
		if (here.some((creature) => creature.side === "foe")) {
			const start = () => dm.table.change((data) => (data.fight = gather(here.filter((creature) => !isDown(creature)), dm.settings.sharedTurns, map?.path)));
			textButton(this.el, "Fight with everyone on the map", start, { icon: "swords", main: true });
		}
		this.nameField("Start a fight: 3 goblins, ogre 59hp");
	}

	/** A field for monsters. They start a fight, or join it. */
	private nameField(placeholder: string): void {
		const field = this.el.createEl("input", { type: "text", cls: "dm-table-add", placeholder, attr: { "aria-label": "Which monsters, and how many" } });
		field.addEventListener("keydown", (event) => {
			const creatures = event.key === "Enter" ? readTyped(field.value) : [];
			if (!creatures.length) return;
			field.value = "";
			later(startFight(this.dm, { creatures }));
		});
	}

	private drawRolling(fight: Fight): void {
		const { table } = this.dm;
		heading(this.el, "Initiative");
		this.el.createDiv({ cls: "dm-table-hint", text: "The monsters have rolled. Type what the players rolled." });
		const list = this.el.createDiv({ cls: "dm-table-rolls" });
		const start = () => table.change((data) => {
			begin(fight, data.creatures);
			if (this.dm.settings.turnSeconds) fight.clock = newClock(this.dm.settings.turnSeconds);
		});
		for (const turn of fight.turns) {
			const row = list.createEl("label");
			row.createSpan({ text: this.nameOf(turn) });
			const field = row.createEl("input", { type: "number", value: turn.initiative === null ? "" : String(turn.initiative) });
			field.addEventListener("input", () => (turn.initiative = field.value === "" ? null : Number(field.value)));
			field.addEventListener("keydown", (event) => {
				if (event.key !== "Enter") return;
				const next = row.nextElementSibling?.querySelector("input");
				if (next) next.focus();
				else start();
			});
		}
		const row = this.el.createDiv({ cls: "dm-table-row" });
		textButton(row, "Start", start, { icon: "swords", main: true });
		textButton(row, "Cancel", () => this.end());
	}

	/* The fight */

	private drawFight(fight: Fight): void {
		const { table } = this.dm;
		const head = heading(this.el, `Round ${fight.round}`);
		this.clock = head.createEl("button", { cls: "dm-table-clock", attr: { "aria-label": "Stop the clock, or let it run" } });
		this.clock.addEventListener("click", () => table.set(() => fight.clock && pauseClock(fight.clock)));
		iconButton(head, "chevron-left", "Back one turn", () => table.change((data) => pass(fight, data.creatures, -1)));
		textButton(head, "Next turn", () => table.change((data) => pass(fight, data.creatures)), { main: true });
		this.list = this.el.createDiv({ cls: "dm-table-turns" });
		fight.turns.forEach((turn) => this.drawTurn(this.list!, fight, turn));
		sortable(this.list, ".dm-table-turn-head", (from, to) => table.change(() => reorder(fight, from, to)));
		this.nameField("Somebody joins: 2 wolves");
		textButton(this.el, "End the fight", () => this.end(), { icon: "flag" });
	}

	private drawTurn(list: HTMLElement, fight: Fight, turn: Turn): void {
		const creatures = this.creatures(turn);
		const row = list.createDiv({ cls: "dm-table-turn" });
		row.toggleClass("is-active", turn.id === fight.now);
		row.toggleClass("is-down", creatures.every(isDown));
		const head = row.createDiv({ cls: "dm-table-turn-head", attr: { "aria-label": "Drag to change the order. Click for hit points and conditions." } });
		setIcon(head.createSpan({ cls: "dm-table-grip" }), "grip-vertical");
		head.createSpan({ cls: "dm-table-initiative", text: String(turn.initiative ?? 0) });
		head.createSpan({ cls: "dm-table-turn-name", text: this.nameOf(turn) });
		if (creatures.length === 1) this.drawState(head, creatures[0]!);
		head.addEventListener("click", () => {
			this.open = this.open === turn.id ? "" : turn.id;
			this.update();
		});
		if (creatures.length > 1) for (const creature of creatures) this.drawMember(row, creature, this.open === turn.id);
		else if (this.open === turn.id && creatures[0]) this.drawControls(row, creatures[0], false);
	}

	/** One of several monsters that share a turn. */
	private drawMember(row: HTMLElement, creature: Creature, open: boolean): void {
		const line = row.createDiv({ cls: "dm-table-member" });
		line.toggleClass("is-down", isDown(creature));
		line.createSpan({ cls: "dm-table-turn-name", text: fullName(creature) });
		this.drawState(line, creature);
		if (open) this.drawControls(row, creature, true);
	}

	private drawState(parent: HTMLElement, creature: Creature): void {
		const signs = creature.conditions.map((name) => CONDITIONS[name] ?? "•").join("");
		if (signs) parent.createSpan({ cls: "dm-table-signs", text: signs, attr: { "aria-label": creature.conditions.join(", ") } });
		if (creature.hp !== undefined) parent.createSpan({ cls: "dm-table-hp-now", text: `${creature.hp}/${creature.maxHp ?? "?"}` });
	}

	private drawControls(row: HTMLElement, creature: Creature, small: boolean): void {
		const { dm } = this;
		const controls = row.createDiv({ cls: "dm-table-controls" });
		hitPoints(controls, dm, [creature.id]);
		iconButton(controls, "activity", "Conditions", (event) => conditionsMenu(dm, [creature.id]).showAtMouseEvent(event));
		if (!small && creature.ac) controls.createSpan({ cls: "dm-table-hint", text: `AC ${creature.ac}` });
		iconButton(controls, "log-out", "Take out of the fight", () => dm.table.change((data) => data.fight && leave(data.fight, [creature.id])));
	}

	private nameOf(turn: Turn): string {
		const creatures = this.creatures(turn);
		const [first] = creatures;
		if (!first) return "";
		return creatures.length > 1 ? `${first.name} × ${creatures.length}` : fullName(first);
	}

	private end(): void {
		this.dm.table.change((data) => {
			data.fight = null;
			this.dm.table.tidy();
		});
	}

	/** Four times a second, so only its text changes. */
	private drawClock(): void {
		const { clock } = this.dm.table.data.fight ?? {};
		this.clock?.toggle(!!clock);
		if (!this.clock || !clock) return;
		const seconds = Math.ceil(timeLeft(clock) / 1000);
		this.clock.setText(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
		this.clock.toggleClass("is-late", seconds <= 5);
		this.clock.toggleClass("is-paused", clock.ends === null);
	}
}
