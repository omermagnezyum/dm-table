/* Small pieces of interface that come back everywhere. */
import { setIcon } from "obsidian";

/** A button with an icon. `label` is what it's called, and shows when you hover it. */
export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: (event: MouseEvent) => void): HTMLButtonElement {
	const button = parent.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
	setIcon(button, icon);
	button.addEventListener("click", onClick);
	return button;
}

export function textButton(parent: HTMLElement, text: string, onClick: (event: MouseEvent) => void, options: { icon?: string; main?: boolean; tip?: string } = {}): HTMLButtonElement {
	const button = parent.createEl("button", { cls: options.main ? "mod-cta" : "" });
	if (options.icon) setIcon(button.createSpan({ cls: "dm-table-button-icon" }), options.icon);
	button.createSpan({ text });
	if (options.tip) button.setAttribute("aria-label", options.tip);
	button.addEventListener("click", onClick);
	return button;
}

/** A row of choices of which one is on. */
export function choice<T extends string>(parent: HTMLElement, options: { value: T; label: string; icon?: string }[], current: T, onPick: (value: T) => void): void {
	const row = parent.createDiv({ cls: "dm-table-choice", attr: { role: "radiogroup" } });
	for (const { value, label, icon } of options) {
		const button = row.createEl("button", { attr: { role: "radio", "aria-checked": String(value === current), "aria-label": label } });
		button.toggleClass("is-active", value === current);
		if (icon) setIcon(button, icon);
		else button.setText(label);
		button.addEventListener("click", () => onPick(value));
	}
}

/** A number with a word before it and a unit behind it. */
export function numberField(
	parent: HTMLElement,
	options: { label: string; unit?: string; value: number | undefined; min?: number; max?: number; step?: number; placeholder?: string; onChange: (value: number) => void },
): HTMLInputElement {
	const field = parent.createEl("label", { cls: "dm-table-field" });
	field.createSpan({ text: options.label });
	const input = field.createEl("input", { type: "number", placeholder: options.placeholder });
	if (options.value !== undefined) input.value = String(options.value);
	if (options.min !== undefined) input.min = String(options.min);
	if (options.max !== undefined) input.max = String(options.max);
	if (options.step !== undefined) input.step = String(options.step);
	if (options.unit) field.createSpan({ text: options.unit });
	input.addEventListener("change", () => {
		const value = Number(input.value);
		if (input.value && Number.isFinite(value)) options.onChange(Math.min(options.max ?? Infinity, Math.max(options.min ?? -Infinity, value)));
	});
	return input;
}

/** Runs something that takes a while, and says so in the console if it fails. */
export function later(work: Promise<unknown>): void {
	work.catch((error: unknown) => console.error("DM Table:", error));
}

const drawn = new WeakMap<HTMLElement, string>();

/**
 * Draws something again, but only if `shows` (everything it depends on) has changed. The field the DM is typing in keeps
 * the keyboard and what's in it: a player who moves shouldn't wipe a number that's half written.
 */
export function redraw(el: HTMLElement, shows: unknown, draw: () => void): void {
	const key = JSON.stringify(shows) ?? "";
	if (drawn.get(el) === key) return;
	drawn.set(el, key);
	const fields = () => [...el.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")];
	const before = fields();
	const focused = before.indexOf(el.doc.activeElement as HTMLInputElement);
	const typed = before[focused]?.value;
	el.empty();
	draw();
	const field = focused >= 0 ? fields()[focused] : undefined;
	field?.focus({ preventScroll: true });
	if (typed && field?.tagName === "INPUT" && !field.value) field.value = typed;
}
