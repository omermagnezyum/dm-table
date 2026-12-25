/* Tokens glide to their new square, so the players can follow who went where. */
import type { Point } from "../table/types";

const LASTS = 320; // milliseconds

interface Trip {
	from: Point;
	to: Point;
	start: number;
}

export class Glide {
	private trips = new Map<string, Trip>();

	/** Where a token is right now, on its way to `to`. */
	at(id: string, to: Point, now: number): Point {
		const trip = this.trips.get(id);
		if (!trip) {
			this.trips.set(id, { from: to, to, start: -Infinity });
			return to;
		}
		if (trip.to.x !== to.x || trip.to.y !== to.y) {
			trip.from = this.between(trip, now);
			trip.to = { x: to.x, y: to.y };
			trip.start = now;
		}
		return this.between(trip, now);
	}

	/** Puts a token there without gliding, for whoever dragged it there. */
	jump(id: string, to: Point): void {
		this.trips.set(id, { from: to, to: { x: to.x, y: to.y }, start: -Infinity });
	}

	moving(now: number): boolean {
		return [...this.trips.values()].some((trip) => now - trip.start < LASTS);
	}

	clear(): void {
		this.trips.clear();
	}

	private between({ from, to, start }: Trip, now: number): Point {
		const t = Math.min(1, (now - start) / LASTS);
		const eased = t * t * (3 - 2 * t);
		return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
	}
}
