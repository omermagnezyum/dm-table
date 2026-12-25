import { Menu } from "obsidian";
import type DmTable from "../main";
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
			const row = this.el.createDiv({ cls: "dm-table-row" });
			if (!screen) textButton(row, "Open their screen", () => later(this.dm.openPlayersScreen()), { icon: "monitor", tip: "A window for a TV, a second monitor or a stream" });
			if (stage.show !== "nothing") textButton(row, dark ? "Show again" : "Black screen", () => table.set((data) => (data.dark = !data.dark)), { icon: dark ? "eye" : "eye-off" });
			this.drawOnline(row);
		});
	}

	private whatTheySee(): string {
		const { stage, dark } = this.dm.table.data;
		if (stage.show === "nothing") return "They see nothing yet. Click a picture in a scene, or show them a map.";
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
