import { Menu } from "obsidian";
import type DmTable from "../main";
import type { Stage } from "../table/types";
import { addFace, MOST_FACES, removeFace } from "../table/faces";
import { FaceChooser } from "../ui/ask";
import { iconButton, later, redraw, textButton } from "../ui/dom";
import { heading, type Section } from "./panel";

/** What the players see, and how they get in. */
export class PlayersSection implements Section {
	constructor(
		private readonly el: HTMLElement,
		private readonly dm: DmTable,
	) {}

	update(): void {
		const { page, table } = this.dm;
		const { stage, dark } = table.data;
		const screen = !!this.dm.playersScreen;
		redraw(this.el, [stage, dark, screen, page.state, page.guests], () => {
			heading(this.el, "Players");
			this.el.createDiv({ cls: "dm-table-hint", text: this.whatTheySee() });
			if (stage.show === "faces") this.drawFaces(stage);
			const row = this.el.createDiv({ cls: "dm-table-row" });
			if (!screen) textButton(row, "Open their screen", () => later(this.dm.openPlayersScreen()), { icon: "monitor", tip: "A window for a TV, a second monitor or a stream" });
			if (stage.show !== "nothing") textButton(row, dark ? "Show again" : "Black screen", () => table.set((data) => (data.dark = !data.dark)), { icon: dark ? "eye" : "eye-off" });
			if (stage.show !== "faces") textButton(row, "Who's talking", () => this.addFace(), { icon: "message-circle", tip: "Show the people in a conversation side by side" });
			this.drawOnline(row);
		});
	}

	/** Click somebody, and the players see that they're the one who's talking. */
	private drawFaces({ faces, speaker, before }: Stage & { show: "faces" }): void {
		const { app, table } = this.dm;
		const row = this.el.createDiv({ cls: "dm-table-row dm-table-talk" });
		const leave = (path: string) => table.set((data) => (data.stage = removeFace(data.stage, path)));
		for (const { name, path } of faces) {
			const file = app.vault.getFileByPath(path);
			const button = row.createEl("button", { cls: "dm-table-face", attr: { "aria-label": `${name} is talking. Right-click: they leave.`, "aria-pressed": String(path === speaker) } });
			button.createEl("img", { attr: { src: file ? app.vault.getResourcePath(file) : "", alt: "" } });
			button.toggleClass("is-active", path === speaker);
			button.addEventListener("click", () => table.set((data) => data.stage.show === "faces" && (data.stage.speaker = path)));
			button.addEventListener("contextmenu", (event) => {
				event.preventDefault();
				leave(path);
			});
		}
		if (faces.length < MOST_FACES) iconButton(row, "plus", "Somebody else", () => this.addFace());
		iconButton(row, "x", "Put them away. The players see what they saw before.", () => table.set((data) => (data.stage = before)));
	}

	private addFace(): void {
		const { app, table } = this.dm;
		const { stage, creatures } = table.data;
		const here = stage.show === "faces" ? stage.faces : [];
		new FaceChooser(app, Object.values(creatures), here, (face) => later(this.dm.show(addFace(table.data.stage, face)))).open();
	}

	private whatTheySee(): string {
		const { stage, dark } = this.dm.table.data;
		if (stage.show === "nothing") return "They see nothing yet. Click a picture in a scene, or show them a map.";
		if (stage.show === "faces") return dark ? "Their screen is black." : `They see: ${stage.faces.map(({ name }) => name).join(", ")}`;
		const name = this.dm.app.vault.getFileByPath(stage.path)?.basename ?? stage.path;
		return dark ? "Their screen is black." : `They see: ${name}`;
	}

	private drawOnline(buttons: HTMLElement): void {
		const { page } = this.dm;
		const { state } = page;
		if (state.is === "closed") {
			textButton(buttons, "Invite players", (event) => this.inviteMenu().showAtMouseEvent(event), { icon: "link", tip: "They open a link and move their own characters" });
			if (state.problem) this.el.createDiv({ cls: "dm-table-problem", text: state.problem });
			return;
		}
		const row = this.el.createDiv({ cls: "dm-table-row" });
		if (state.is === "opening") {
			row.createSpan({ cls: "dm-table-hint", text: state.step });
			textButton(row, "Stop", () => page.close());
			return;
		}
		textButton(row, "Copy the link", () => later(page.copyLink()), { icon: "copy", main: !page.guests.length });
		iconButton(row, page.held ? "lock" : "lock-open", page.held ? "Nobody can move. Click to let them." : "Players can move. Click to hold them.", () => page.hold(!page.held)).toggleClass("is-active", page.held);
		iconButton(row, "x", "Close the page. The link stops working.", () => page.close());
		const names = page.guests.map((name: string) => name || "Somebody who's choosing");
		this.el.createDiv({ cls: "dm-table-hint", text: names.length ? `Here: ${names.join(", ")}` : "Nobody has opened the link yet. Send it to your players." });
		if (state.note) this.el.createDiv({ cls: "dm-table-hint", text: state.note });
	}

	private inviteMenu(): Menu {
		return new Menu()
			.addItem((item) => item.setTitle("Over the internet").setIcon("globe").onClick(() => later(this.dm.page.invite("internet"))))
			.addItem((item) => item.setTitle("On this Wi-Fi only").setIcon("wifi").onClick(() => later(this.dm.page.invite("wifi"))));
	}
}
