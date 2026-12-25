import type DmTable from "../main";
import { iconButton, redraw } from "../ui/dom";
import { heading, type Section } from "./panel";

/** What's playing. It isn't there while nothing is. */
export class MusicSection implements Section {
	private readonly controls: HTMLElement;

	constructor(
		private readonly el: HTMLElement,
		private readonly dm: DmTable,
	) {
		this.controls = el.createDiv();
		el.append(dm.music.holder);
	}

	update(): void {
		const { music, settings } = this.dm;
		const { current } = music;
		this.el.toggle(!!current);
		redraw(this.controls, current && [current.name, music.at, music.sounds.length, music.paused], () => {
			if (!current) return;
			heading(this.controls, "Music");
			this.controls.createDiv({ cls: "dm-table-track", text: current.name });
			const row = this.controls.createDiv({ cls: "dm-table-row" });
			if (music.sounds.length > 1) iconButton(row, "skip-back", "Previous", () => music.step(-1));
			iconButton(row, music.paused ? "play" : "pause", music.paused ? "Play" : "Pause", () => music.pause());
			if (music.sounds.length > 1) iconButton(row, "skip-forward", "Next", () => music.step(1));
			iconButton(row, "square", "Stop", () => music.stop());
			const volume = row.createEl("input", { type: "range", cls: "slider", attr: { min: "0", max: "100", "aria-label": "Volume" } });
			volume.value = String(settings.volume);
			volume.addEventListener("input", () => music.setVolume(Number(volume.value)));
		});
	}
}
