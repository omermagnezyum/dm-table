/* The page players open from a link. This opens it, closes it, and tells the side panel how it's going. */
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { Notice, Platform } from "obsidian";
import type DmTable from "../main";
import { keepAwake } from "./awake";
import { Room } from "./room";
import { PageServer } from "./server";
import { findCloudflared, Tunnel } from "./tunnel";

export type PageState = { is: "closed"; problem?: string } | { is: "opening"; step: string } | { is: "open"; link: string; note?: string };

const INSTALL = Platform.isWin ? "winget install Cloudflare.cloudflared" : Platform.isMacOS ? "brew install cloudflared" : "";

export class PlayersPage {
	state: PageState = { is: "closed" };
	private room: Room | null = null;
	private server: PageServer | null = null;
	private tunnel: Tunnel | null = null;
	/** The end of the link. A browser keeps what's after the "#" to itself, so only the page can read it. */
	private key = "";
	/** There was a link before this one. */
	private linked = false;
	private sleep: () => void = () => {};
	private listeners = new Set<() => void>();

	constructor(private readonly dm: DmTable) {}

	get isOpen(): boolean {
		return this.state.is !== "closed";
	}

	/** The characters of whoever has the page open. Somebody who's still choosing has no name yet. */
	get guests(): string[] {
		return this.room?.names ?? [];
	}

	get held(): boolean {
		return this.room?.held ?? false;
	}

	/** Lets nobody move for a moment. */
	hold(on: boolean): void {
		if (!this.room) return;
		this.room.held = on;
		this.room.soon();
		this.tell();
	}

	listen(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Opens the page if it isn't, and puts the link on the clipboard. */
	async invite(over: "internet" | "wifi" = "internet"): Promise<void> {
		if (this.state.is === "open") return this.copyLink();
		if (this.state.is === "opening") return;
		if (!Platform.isDesktopApp) return void new Notice("Inviting players needs Obsidian on a computer.");
		this.set({ is: "opening", step: "Starting…" });
		this.key = randomBytes(16).toString("base64url");
		const room = (this.room = new Room(this.dm, this.key, () => this.tell()));
		const server = (this.server = new PageServer(room.gallery, (socket) => room.join(socket)));
		this.sleep = keepAwake(window); // it has to answer while Obsidian is behind another window
		let port: number;
		try {
			port = await server.open(over === "wifi");
		} catch {
			return this.close("I couldn't start the page on this computer.");
		}
		if (over === "wifi") return this.openOnWifi(port);
		this.tunnel = new Tunnel(port, server.mark, this.dm.settings.cloudflared, {
			step: (step) => this.set({ is: "opening", step }),
			up: (address, through, sure) => this.ready(address, noteFor(through, sure, this.dm.settings.cloudflared)),
			down: (problem) => this.close(problem),
		});
		await this.tunnel.open();
	}

	private openOnWifi(port: number): void {
		const address = localAddress();
		if (!address) return this.close("This computer isn't on a network.");
		this.ready(`http://${address}:${port}`, "For phones and computers on the same Wi-Fi. If it doesn't open there, your firewall may be blocking Obsidian.");
	}

	private ready(address: string, note?: string): void {
		this.set({ is: "open", link: `${address}/#${this.key}`, note });
		if (this.linked) new Notice("The old link broke, so there's a new one.");
		this.linked = true;
		void this.copyLink();
	}

	async copyLink(): Promise<void> {
		if (this.state.is !== "open") return;
		try {
			await navigator.clipboard.writeText(this.state.link);
			new Notice("The link is on your clipboard. Send it to your players only: whoever has it can join.");
		} catch {
			new Notice(this.state.link, 20_000); // Obsidian isn't in front, and then the clipboard is out of reach
		}
	}

	close(problem?: string): void {
		this.tunnel?.close();
		this.room?.close();
		this.server?.close();
		this.sleep();
		this.sleep = () => {};
		this.tunnel = this.room = this.server = null;
		this.linked = false;
		this.set({ is: "closed", problem });
	}

	private set(state: PageState): void {
		this.state = state;
		this.tell();
	}

	private tell(): void {
		for (const listener of [...this.listeners]) listener();
	}
}

/** What the DM should know about the link. */
function noteFor(through: string, sure: boolean, cloudflared: string): string | undefined {
	if (!sure) return "I couldn't try the link from here. Open it on your phone before you send it.";
	if (through === "localhost.run" && !findCloudflared(cloudflared) && INSTALL) {
		return `The link goes through localhost.run, and may change after a while. It's steadier with Cloudflare's free program. To install it, once: ${INSTALL}`;
	}
	return undefined;
}

/** This computer's address on the Wi-Fi, and not the one of a virtual machine. */
function localAddress(): string | undefined {
	const cards = Object.entries(networkInterfaces()).filter(([name]) => !/vethernet|virtual|vmware|docker|wsl|vbox/i.test(name));
	const found = cards.flatMap(([, addresses]) => addresses ?? []).filter(({ family, internal }) => family === "IPv4" && !internal);
	return (found.find(({ address }) => address.startsWith("192.168.")) ?? found[0])?.address;
}
