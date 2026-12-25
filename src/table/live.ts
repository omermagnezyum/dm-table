/* Rulers and pings: everybody sees them, and nobody needs them again a moment later. They're never saved. */
import type { Ruler } from "../draw/marks";
import type { Point } from "./types";

export type News =
	| { kind: "ruler"; who: string; ruler: Ruler | null }
	/** `who` is the id of whoever points, `name` is what the others read. */
	| { kind: "ping"; who: string; name?: string; at: Point; color: string };

/** A finished ruler stays this long, so everybody can read it. */
const READING = 6000;

export class Live {
	/** By who holds them: "dm", or the id of a character. */
	readonly rulers = new Map<string, Ruler>();
	private timers = new Map<string, number>();
	private listeners = new Set<(news: News) => void>();

	listen(listener: (news: News) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	measure(who: string, ruler: Ruler | null, finished: boolean): void {
		window.clearTimeout(this.timers.get(who));
		if (ruler) this.rulers.set(who, ruler);
		else if (!this.rulers.delete(who)) return;
		if (ruler && finished) this.timers.set(who, window.setTimeout(() => this.measure(who, null, true), READING));
		this.tell({ kind: "ruler", who, ruler });
	}

	ping(who: string, at: Point, color: string, name?: string): void {
		this.tell({ kind: "ping", who, name, at, color });
	}

	clear(): void {
		for (const who of [...this.rulers.keys()]) this.measure(who, null, true);
	}

	private tell(news: News): void {
		for (const listener of [...this.listeners]) listener(news);
	}
}
