/* Which part of a map is in view. */
import { clamp } from "../geometry/measure";
import type { Box, Point } from "../table/types";

export class Camera {
	/** The top left corner of the view, in squares. */
	x = 0;
	y = 0;
	/** Pixels per square. */
	zoom = 50;
	/** The size of the view, in pixels. */
	width = 1;
	height = 1;

	/** From pixels in the view to squares on the map. */
	toMap(p: Point): Point {
		return { x: this.x + p.x / this.zoom, y: this.y + p.y / this.zoom };
	}

	/** From squares on the map to pixels in the view. */
	toView(p: Point): Point {
		return { x: (p.x - this.x) * this.zoom, y: (p.y - this.y) * this.zoom };
	}

	/** The part of the map that's in view. */
	get box(): Box {
		return { x: this.x, y: this.y, width: this.width / this.zoom, height: this.height / this.zoom };
	}

	/** Shows this part of the map, as big as it gets, in the middle. */
	fit(box: Box, margin = 0): void {
		const fits = Math.min((this.width - 2 * margin) / box.width, (this.height - 2 * margin) / box.height);
		this.zoom = Math.max(1, fits); // a tab that isn't in view has no room at all
		this.x = box.x + box.width / 2 - this.width / this.zoom / 2;
		this.y = box.y + box.height / 2 - this.height / this.zoom / 2;
	}

	/** Zooms in (more than 1) or out, and keeps the spot under the pointer where it is. */
	zoomAt(by: number, at: Point, map: Pick<Box, "width" | "height">): void {
		const spot = this.toMap(at);
		const whole = Math.min(this.width / map.width, this.height / map.height);
		this.zoom = clamp(this.zoom * by, Math.min(whole * 0.8, 40), 260);
		this.x = spot.x - at.x / this.zoom;
		this.y = spot.y - at.y / this.zoom;
		this.keepIn(map);
	}

	/** Moves the view by this many pixels. */
	pan(dx: number, dy: number, map: Pick<Box, "width" | "height">): void {
		this.x -= dx / this.zoom;
		this.y -= dy / this.zoom;
		this.keepIn(map);
	}

	/** The middle of the view never leaves the map. */
	keepIn(map: Pick<Box, "width" | "height">): void {
		const { width, height } = this.box;
		this.x = clamp(this.x, -width / 2, map.width - width / 2);
		this.y = clamp(this.y, -height / 2, map.height - height / 2);
	}

	/** Puts a spot in the middle. */
	center(p: Point): void {
		this.x = p.x - this.width / this.zoom / 2;
		this.y = p.y - this.height / this.zoom / 2;
	}
}
