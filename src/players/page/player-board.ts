/* A player's map: the same as the DM's, but they move only their own character, and everything goes through the DM. */
import type { Pictures } from "../../draw/tokens";
import type { Diagonals } from "../../geometry/measure";
import type { Area, Point } from "../../table/types";
import type { MapView, TokenView } from "../../table/view";
import { Board } from "../../tools/board";
import { unpack } from "../bits";
import type { FromPlayer, ToPlayer } from "../messages";
import { Ground, loadPicture } from "./ground";

export type View = ToPlayer & { say: "view" };

export class PlayerBoard extends Board {
	map: MapView | null = null;
	diagonals: Diagonals = "5";
	color = "#ffe08a";
	/** The id of their character. */
	me = "";
	/** Why they can't move right now. */
	waiting = "";
	private mayMoveNow = false;
	private rulerTimer = 0;
	private rulerSent = 0;
	private readonly ground = new Ground(() => this.redraw());
	private readonly faces = new Map<string, ImageBitmap | null>();
	/** The map as the DM's computer last described it. */
	private sent: MapView | null = null;

	constructor(
		canvas: HTMLCanvasElement,
		private readonly send: (message: FromPlayer) => void,
		private readonly say: (text: string) => void,
	) {
		super(canvas);
	}

	show(view: View): void {
		const before = this.map?.id;
		this.diagonals = view.diagonals;
		this.mayMoveNow = view.me.mayMove;
		this.waiting = view.me.waiting ?? "";
		if (!view.map) {
			this.map = this.sent = null;
			return this.redraw();
		}
		const { known, pieces, ...map } = view.map;
		this.sent = { ...map, known: known === undefined ? undefined : unpack(known, map.columns * map.rows) };
		this.map = this.sent;
		this.ground.set(pieces, before === map.id);
		if (before !== map.id) {
			this.glide.clear();
			this.findMe();
		}
		this.redraw();
	}

	/** Their own token. */
	get token(): TokenView | undefined {
		return this.map?.tokens.find((token) => token.id === this.me);
	}

	/** Puts their character in the middle, or shows the whole map if they aren't on it. */
	findMe(): void {
		const { token } = this;
		if (!token) return this.showAll();
		// At least nine squares fit, also on a phone
		this.lookAt({ x: token.x + token.size / 2, y: token.y + token.size / 2 }, Math.min(70, this.camera.width / 9));
	}

	/** The DM's computer said no: everybody goes back to where they were. */
	takeBack(): void {
		this.map = this.sent;
		this.redraw();
	}

	drawGround(ctx: CanvasRenderingContext2D): void {
		this.ground.draw(ctx, this.camera);
	}

	readonly pictures: Pictures = (id) => {
		const face = this.faces.get(id);
		if (face !== undefined) return face;
		this.faces.set(id, null);
		loadPicture(id)
			.then((picture) => {
				this.faces.set(id, picture);
				this.redraw();
			})
			.catch(() => {});
		return null;
	};

	mayMove(token: TokenView): boolean {
		return token.id === this.me && this.mayMoveNow;
	}

	refuse({ id }: TokenView): void {
		if (id === this.me && this.waiting) this.say(this.waiting);
	}

	moveTokens(moves: Record<string, Point>): void {
		const to = moves[this.me];
		if (!to || !this.map) return;
		// Shows it at once. The answer comes a moment later, and may put them somewhere else.
		const place = { x: Math.round(to.x), y: Math.round(to.y) };
		this.map = { ...this.map, tokens: this.map.tokens.map((token) => (token.id === this.me ? { ...token, ...place } : token)) };
		this.send({ say: "move", ...to });
		this.redraw();
	}

	putArea({ shape, feet, angle, x, y, on }: Area): void {
		this.send({ say: "area", area: { shape, feet, angle, x, y }, aroundMe: on === this.me });
	}

	measure(line: Point[] | null, finished: boolean): void {
		if (line) this.rulers.set("me", { line, color: this.color });
		else this.rulers.delete("me");
		this.redraw();
		// While it moves, a few times per second is enough for the others
		window.clearTimeout(this.rulerTimer);
		const wait = finished ? 0 : Math.max(0, this.rulerSent + 90 - performance.now());
		this.rulerTimer = window.setTimeout(() => {
			this.rulerSent = performance.now();
			this.send({ say: "ruler", line, finished });
		}, wait);
	}

	point(at: Point): void {
		this.ping(at, this.color);
		this.send({ say: "ping", at });
	}
}
