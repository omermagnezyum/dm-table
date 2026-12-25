/* A list whose rows can be dragged up and down. */

const SLACK = 4; // pixels before a press becomes a drag

/** `onMove` is told where the row was and where it went, counted among the rows. Everything in `handle` can be grabbed. */
export function sortable(list: HTMLElement, handle: string, onMove: (from: number, to: number) => void): void {
	list.addEventListener("pointerdown", (event) => {
		const target = event.target as HTMLElement;
		const row = target.closest<HTMLElement>(".dm-table-turn");
		if (event.button !== 0 || !row || !target.closest(handle) || target.closest("button, input")) return;
		drag(list, row, event, onMove);
	});
}

/** Is somebody dragging a row right now? */
export const isSorting = (list: HTMLElement): boolean => list.hasClass("is-sorting");

function drag(list: HTMLElement, row: HTMLElement, start: PointerEvent, onMove: (from: number, to: number) => void): void {
	const rows = [...list.querySelectorAll<HTMLElement>(".dm-table-turn")];
	const boxes = rows.map((one) => one.getBoundingClientRect());
	const from = rows.indexOf(row);
	const own = boxes[from]!;
	let to = from;
	const stop = new AbortController();
	const { signal } = stop;

	const move = (event: PointerEvent) => {
		const by = event.clientY - start.clientY;
		if (!isSorting(list) && Math.abs(by) < SLACK) return;
		if (!isSorting(list)) {
			list.addClass("is-sorting");
			row.addClass("is-dragged");
			row.setPointerCapture(event.pointerId);
		}
		// A row makes room once the dragged one covers its middle
		const middle = (i: number) => boxes[i]!.top + boxes[i]!.height / 2;
		to = from;
		while (to > 0 && own.top + by < middle(to - 1)) to--;
		while (to < rows.length - 1 && own.bottom + by > middle(to + 1)) to++;
		rows.forEach((one, i) => {
			const shift = i === from ? by : i >= to && i < from ? own.height : i <= to && i > from ? -own.height : 0;
			one.setCssProps({ "--shift": `${shift}px` });
		});
	};
	const end = (done: boolean) => {
		stop.abort();
		const dragged = isSorting(list);
		list.removeClass("is-sorting");
		row.removeClass("is-dragged");
		for (const one of rows) one.setCssProps({ "--shift": "0px" });
		if (dragged && done && to !== from) onMove(from, to);
		// The press that ends a drag isn't a click on the row
		if (dragged) row.addEventListener("click", (event) => event.stopPropagation(), { capture: true, once: true });
	};
	const { win } = list;
	win.addEventListener("pointermove", move, { signal });
	win.addEventListener("pointerup", () => end(true), { signal });
	win.addEventListener("pointercancel", () => end(false), { signal });
	win.addEventListener("keydown", (event) => event.key === "Escape" && end(false), { signal, capture: true });
}
