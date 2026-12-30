/*
 * The players who have the page open. What they ask for is checked here: a player can move only their own character,
 * only when it's allowed, and only to a square they know. What they get is made here too, from playersView().
 */
import { timingSafeEqual } from "node:crypto";
import { Notice, type TFile } from "obsidian";
import type { WebSocket } from "ws";
import type { Ruler } from "../draw/marks";
import { SHAPES } from "../geometry/areas";
import type DmTable from "../main";
import { hurt, newId } from "../table/creatures";
import { pass } from "../table/fight";
import type { Area, BattleMap, Creature, Point } from "../table/types";
import { colorOf, playersView, type PlayersView } from "../table/view";
import { later } from "../ui/dom";
import { pack } from "./bits";
import { draw, Gallery } from "./gallery";
import type { FromPlayer, ToPlayer } from "./messages";
import { MapPieces } from "./pieces";

const PERSON_COLOR = "#ffe08a"; // for whoever only watches
const FASTEST = 60; // milliseconds between two updates
const FACE = 256; // pixels
const PORTRAIT = 1000; // pixels
const LARGEST_PICTURE = 2200; // pixels

interface Guest {
	socket: WebSocket;
	/** They have the key. */
	in: boolean;
	/** The id of their character, or empty. */
	character: string;
	/** What they were sent last, so nothing is sent twice. */
	sent: Map<ToPlayer["say"], string>;
	/** Messages they may still send right now. */
	allowance: number;
	heard: number;
}

export class Room {
	readonly gallery = new Gallery();
	/** Nobody can move for a moment. */
	held = false;
	private readonly guests = new Set<Guest>();
	private readonly pieces = new MapPieces(this.gallery);
	/** The players get an id instead of the path, just to tell one map from the next. */
	private shownMap = { path: "", id: "" };
	/** Rulers that changed since the last update. */
	private readonly rulers = new Map<string, Ruler | null>();
	private timer = 0;
	private last = 0;
	private readonly stop: (() => void)[];

	constructor(
		private readonly dm: DmTable,
		private readonly key: string,
		/** Somebody came, went or chose a character. */
		private readonly changed: () => void,
	) {
		this.stop = [
			dm.table.listen(() => this.soon()),
			dm.live.listen((news) => {
				if (news.kind === "ruler") {
					this.rulers.set(news.who, news.ruler);
					return this.soon();
				}
				const { who, at, color, name } = news;
				this.tellOthers(who, { say: "ping", at, color, name });
			}),
		];
	}

	/** Who's here: the names of their characters, or nothing for somebody who's still choosing. */
	get names(): string[] {
		return [...this.guests].filter((guest) => guest.in).map((guest) => this.creature(guest)?.name ?? "");
	}

	join(socket: WebSocket): void {
		const guest: Guest = { socket, in: false, character: "", sent: new Map(), allowance: 60, heard: Date.now() };
		this.guests.add(guest);
		// Whoever doesn't have the key is out after a few seconds
		window.setTimeout(() => guest.in || socket.close(), 8000);
		socket.on("message", (data) => this.hear(guest, (data as Buffer).toString()));
		socket.on("close", () => {
			this.guests.delete(guest);
			if (guest.character) this.dm.live.measure(guest.character, null, true);
			this.changed();
			this.soon();
		});
		socket.on("error", () => socket.close());
	}

	close(): void {
		window.clearTimeout(this.timer);
		for (const stop of this.stop) stop();
		for (const guest of this.guests) this.send(guest, { say: "bye" });
		this.gallery.clear();
	}

	/* What they say */

	private hear(guest: Guest, text: string): void {
		// Thirty messages a second is more than any hand makes
		const now = Date.now();
		guest.allowance = Math.min(60, guest.allowance + (now - guest.heard) * 0.03) - 1;
		guest.heard = now;
		if (guest.allowance < 0) return guest.socket.close();
		const message = readMessage(text);
		if (message?.say === "hello") return this.welcome(guest, message);
		if (!message || !guest.in) return guest.socket.close();
		const refusal = this.act(guest, message);
		if (refusal) this.send(guest, { say: "no", why: refusal });
	}

	private welcome(guest: Guest, { key, character }: { key: string; character?: string }): void {
		const given = Buffer.from(String(key));
		const right = Buffer.from(this.key);
		if (given.length !== right.length || !timingSafeEqual(given, right)) return guest.socket.close();
		guest.in = true;
		this.play(guest, String(character ?? ""));
	}

	private play(guest: Guest, id: string): void {
		const character = this.dm.table.party.find((one) => one.id === id);
		guest.character = character?.id ?? "";
		if (character) new Notice(`${character.name} is at the table.`);
		this.changed();
		this.soon();
	}

	/** Does what a player asks, or says why not. */
	private act(guest: Guest, message: FromPlayer): string | undefined {
		const { dm } = this;
		const map = this.map;
		const character = this.creature(guest);
		switch (message.say) {
			case "play":
				this.play(guest, String(message.character));
				break;
			case "ping":
				if (map && isPoint(message.at)) dm.live.ping(guest.character || "guest", message.at, this.colorOf(character), character?.name);
				break;
			case "ruler": {
				const line = Array.isArray(message.line) ? message.line.filter(isPoint).slice(0, 2) : null;
				if (map && character) dm.live.measure(character.id, line?.length === 2 ? { line, color: this.colorOf(character) } : null, message.finished === true);
				break;
			}
			case "area":
				if (map && character) this.putArea(map, character, message);
				break;
			case "move":
				// Their page has moved the token already, so it needs an answer even if nothing changed
				guest.sent.delete("view");
				this.soon();
				return map && character ? this.move(map, character, message) : "Your character isn't on this map.";
			case "hurt": {
				const damage = Math.round(Number(message.damage));
				if (!character || character.maxHp === undefined || !damage || Math.abs(damage) > 9999) break;
				dm.table.change(() => hurt(character, damage));
				new Notice(`${character.name} ${damage > 0 ? `lost ${damage}` : `got back ${-damage}`} hit points: ${character.hp} of ${character.maxHp}.`);
				break;
			}
			case "done": {
				const { fight, creatures } = dm.table.data;
				if (!fight || !character || !this.isUp(character) || !dm.settings.playersPass) return "It isn't your turn.";
				if (this.held) return "Your DM is holding everyone for a moment.";
				dm.table.change(() => pass(fight, creatures));
				break;
			}
		}
		return undefined;
	}

	private move(map: BattleMap, character: Creature, to: Point): string | undefined {
		const { table } = this.dm;
		const token = map.tokens.find((one) => one.creature === character.id);
		if (!token || character.hidden) return "Your character isn't on this map.";
		const waiting = this.waiting(character);
		if (waiting) return waiting;
		if (!isPoint(to)) return undefined;
		// Whoever they can't see isn't in the way, or they'd find out that somebody is there
		const view = playersView(table).map;
		const solid = (id: string) => !!view?.tokens.some((one) => one.id === id);
		const landing = table.landingOf(map, character.id, to, solid);
		if (view?.known && !view.known[landing.y * view.columns + landing.x]) return "You can't see what's there.";
		table.change(() => table.move(map, { [character.id]: to }, solid));
		return undefined;
	}

	/** A player has one area at a time. */
	private putArea(map: BattleMap, character: Creature, { area, aroundMe }: { area: Partial<Area> | null; aroundMe?: boolean }): void {
		const shape = area?.shape && area.shape in SHAPES ? area.shape : undefined;
		const feet = Number(area?.feet);
		const angle = Number(area?.angle);
		const fine = shape && isPoint(area) && feet > 0 && feet <= 300 && Number.isFinite(angle);
		if (area && !fine) return;
		this.dm.table.change(() => {
			map.areas = map.areas.filter((one) => one.owner !== character.id);
			if (!fine) return;
			const on = aroundMe && shape === "circle" ? character.id : undefined;
			map.areas.push({ id: newId(), shape, feet, angle, x: area.x, y: area.y, color: this.colorOf(character), owner: character.id, on });
		});
	}

	/* Rules */

	private get map(): BattleMap | undefined {
		const { stage, dark, maps } = this.dm.table.data;
		return stage.show === "map" && !dark ? maps[stage.path] : undefined;
	}

	private creature(guest: Guest): Creature | undefined {
		return this.dm.table.creature(guest.character);
	}

	private colorOf(character?: Creature): string {
		return character ? colorOf(character, this.dm.table.party) : PERSON_COLOR;
	}

	private isUp(character: Creature): boolean {
		const { fight } = this.dm.table.data;
		return !!fight?.round && !!fight.turns.find((turn) => turn.id === fight.now)?.creatures.includes(character.id);
	}

	/** Why this character can't move now. Nothing if they can. */
	private waiting(character: Creature): string | undefined {
		if (this.held) return "Your DM is holding everyone for a moment.";
		const { fight } = this.dm.table.data;
		const fighting = !!fight?.round && fight.turns.some((turn) => turn.creatures.includes(character.id));
		return fighting && this.dm.settings.waitForTurn && !this.isUp(character) ? "It isn't your turn yet." : undefined;
	}

	/* What they get */

	/** Sends the news, but not more often than a few times per second. */
	soon(): void {
		if (this.timer || !this.guests.size) return;
		this.timer = window.setTimeout(() => {
			this.timer = 0;
			this.last = Date.now();
			later(this.update());
		}, Math.max(0, FASTEST - (Date.now() - this.last)));
	}

	private async update(): Promise<void> {
		for (const [who, ruler] of this.rulers) this.tellOthers(who, { say: "ruler", who, ruler });
		this.rulers.clear();
		const view = playersView(this.dm.table);
		const party: ToPlayer = { say: "party", party: this.party() };
		const shown = await this.shared(view);
		for (const guest of this.guests) {
			if (!guest.in) continue;
			this.sendNew(guest, party);
			this.sendNew(guest, { say: "view", show: view.show, ...shown, fight: view.fight, diagonals: this.dm.settings.diagonals, me: this.about(guest) });
		}
	}

	/** What everybody gets, without the name or the path of any file. */
	private async shared(view: PlayersView): Promise<Pick<ToPlayer & { say: "view" }, "picture" | "map" | "faces">> {
		if (view.faces) {
			return {
				faces: view.faces.flatMap(({ path, speaks }) => {
					const face = this.dm.app.vault.getFileByPath(path);
					return face ? [{ picture: this.smallId(face, PORTRAIT, 0.86), speaks }] : [];
				}),
			};
		}
		const file = view.path ? this.dm.app.vault.getFileByPath(view.path) : null;
		if (!file) return {};
		if (view.show === "picture") return { picture: this.pictureId(file) };
		const map = this.dm.table.data.maps[file.path];
		if (!map || !view.map) return {};
		const { known: squares, ...rest } = view.map;
		const pieces = this.pieces.cut(map, view.map, await this.dm.pictures.full(file));
		const tokens = rest.tokens.map((token) => ({ ...token, picture: token.picture && this.faceId(token.picture) }));
		if (this.shownMap.path !== file.path) this.shownMap = { path: file.path, id: newId() };
		return { map: { ...rest, id: this.shownMap.id, tokens, known: squares && pack(squares), pieces } };
	}

	private about(guest: Guest): (ToPlayer & { say: "view" })["me"] {
		const character = this.creature(guest);
		if (!character) return { mayMove: false, mayPass: false };
		const waiting = this.waiting(character);
		return { hp: character.hp, maxHp: character.maxHp, waiting, mayMove: !waiting, mayPass: this.dm.settings.playersPass && !this.held && this.isUp(character) };
	}

	private party(): (ToPlayer & { say: "party" })["party"] {
		const { party } = this.dm.table;
		return party.map((character) => ({
			id: character.id,
			name: character.name,
			color: this.colorOf(character),
			picture: character.picture && this.faceId(character.picture),
			taken: [...this.guests].some((guest) => guest.character === character.id),
		}));
	}

	/** A picture for a token. */
	private faceId(path: string): string | undefined {
		const file = this.dm.app.vault.getFileByPath(path);
		return file ? this.smallId(file, FACE, 0.86) : undefined;
	}

	private pictureId(file: TFile): string {
		return this.smallId(file, LARGEST_PICTURE, 0.86);
	}

	/** A picture that's no larger than this. */
	private smallId(file: TFile, side: number, quality: number): string {
		return this.gallery.id(`${side} ${file.path} ${file.stat.mtime}`, async () => {
			const picture = await this.dm.pictures.read(file);
			const scale = Math.min(1, side / Math.max(picture.width, picture.height));
			return draw(picture.width * scale, picture.height * scale, quality, (ctx) => ctx.drawImage(picture, 0, 0, ctx.canvas.width, ctx.canvas.height));
		});
	}

	/** Tells everybody but whoever did it: they've seen it already. */
	private tellOthers(who: string, message: ToPlayer): void {
		for (const guest of this.guests) if (guest.in && guest.character !== who) this.send(guest, message);
	}

	private send(guest: Guest, message: ToPlayer): void {
		if (guest.socket.readyState === guest.socket.OPEN) guest.socket.send(JSON.stringify(message));
	}

	private sendNew(guest: Guest, message: ToPlayer): void {
		const text = JSON.stringify(message);
		if (guest.sent.get(message.say) === text) return;
		guest.sent.set(message.say, text);
		this.send(guest, message);
	}
}

/* What comes from outside can be anything */

function readMessage(text: string): FromPlayer | null {
	try {
		const message: unknown = JSON.parse(text);
		return typeof message === "object" && message ? (message as FromPlayer) : null;
	} catch {
		return null;
	}
}

function isPoint(p: unknown): p is Point {
	const { x, y } = (p ?? {}) as Partial<Point>;
	return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 1000 && Math.abs(y) < 1000;
}
