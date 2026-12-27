/*
 * An address on the internet for the players' page. The page runs on this computer, where nobody outside can reach it,
 * so another program has to let them in:
 *
 *   cloudflared   Cloudflare's free program, if the DM has installed it. The steadiest way.
 *   ssh           Comes with Windows, macOS and Linux, and goes through localhost.run.
 *
 * Both give a new address every time, and neither needs an account. Nothing is installed here.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { promises as dns } from "node:dns";
import { Platform, requestUrl } from "obsidian";
import { cloudflaredPlaces, sshPlaces } from "./programs";

/** How long to wait before trying again after the way in broke down, in seconds. */
const TRY_AGAIN = [1, 5, 15, 30, 60, 60];
const PATIENCE = 75_000; // milliseconds until a new address works everywhere

interface Way {
	name: "Cloudflare" | "localhost.run";
	/** Where the program could be. */
	places: string[];
	args: string[];
	/** Finds the address in what the program says. */
	address: (said: string) => string | undefined;
}

export interface TunnelEvents {
	step: (text: string) => void;
	/** There's an address, and it works. `sure` is false if it couldn't be tried from here. */
	up: (address: string, through: Way["name"], sure: boolean) => void;
	down: (problem: string) => void;
}

export class Tunnel {
	/** The DM has installed Cloudflare's program. Known as soon as it has started. */
	hasCloudflared = false;
	private child: ChildProcess | null = null;
	private closed = false;

	constructor(
		private readonly port: number,
		/** What the page answers at /mark, so we know it's ours. */
		private readonly mark: string,
		private readonly cloudflared: string,
		private readonly on: TunnelEvents,
	) {}

	async open(): Promise<void> {
		if (await this.tryEveryWay()) return;
		this.on.down("I couldn't get a link. Is this computer online? A firewall or a VPN can be in the way too.");
	}

	/** It worked, and then it broke down. */
	private async reopen(): Promise<void> {
		for (const seconds of TRY_AGAIN) {
			this.on.step("The connection broke. Trying again…");
			await sleep(seconds * 1000);
			if (await this.tryEveryWay()) return;
		}
		this.on.down("The connection broke, and I couldn't get it back. Is this computer online?");
	}

	/** One way after the other, until there's a link or the DM has had enough of it. */
	private async tryEveryWay(): Promise<boolean> {
		for (const way of this.ways()) {
			if (this.closed) return true;
			if ((await this.start(way)) || this.closed) return true;
			this.stop();
		}
		return false;
	}

	close(): void {
		this.closed = true;
		this.stop();
	}

	private stop(): void {
		const { child } = this;
		this.child = null;
		child?.kill();
	}

	private ways(): Way[] {
		return [
			{
				name: "Cloudflare",
				places: cloudflaredPlaces(this.cloudflared, process.env, Platform.isWin),
				args: ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${this.port}`],
				address: (said) => last(said.matchAll(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/gi)),
			},
			{
				name: "localhost.run",
				places: sshPlaces(process.env, Platform.isWin),
				args: ["-T", "-o", "StrictHostKeyChecking=accept-new", "-o", "ServerAliveInterval=30", "-o", "ExitOnForwardFailure=yes", "-R", `80:127.0.0.1:${this.port}`, "nokey@localhost.run", "--", "--output", "json"],
				address: (said) => last(said.matchAll(/https:\/\/[a-z0-9-]+\.lhr\.[a-z]+/gi)) ?? withHttps(last(said.matchAll(/(?<="address"\s*:\s*")(?!admin\.|www\.|localhost\.run)[a-z0-9.-]+\.[a-z]{2,}/gi))),
			},
		];
	}

	/** Starts the program, wherever it is, and waits until its address works. False if it doesn't get that far. */
	private async start(way: Way): Promise<boolean> {
		for (const place of way.places) {
			const works = await this.run(place, way).catch(() => null);
			if (works !== null || this.closed) return !!works;
		}
		return false;
	}

	/** Null if there's no such program in this place. */
	private run(place: string, way: Way): Promise<boolean | null> {
		return new Promise((resolve) => {
			let said = "";
			let address = "";
			let worked = false;
			const child = spawn(place, way.args, { windowsHide: true });
			this.child = child;
			const late = window.setTimeout(() => resolve(false), 40_000);
			child.on("spawn", () => {
				if (way.name === "Cloudflare") this.hasCloudflared = true;
				this.on.step(`Asking ${way.name} for an address…`);
			});
			const hear = (words: Buffer) => {
				said = (said + String(words)).slice(-8000);
				const now = way.address(said);
				if (!now || now === address || this.child !== child) return;
				// localhost.run hands out another address now and then
				address = now;
				window.clearTimeout(late);
				this.on.step("Got a link. Waiting until it works…");
				void this.works(now, way).then((sure) => {
					if (this.child !== child || address !== now) return; // it stopped, or there's a newer address
					worked = true;
					this.on.up(address, way.name, sure);
					resolve(true);
				});
			};
			child.stdout.on("data", hear);
			child.stderr.on("data", hear);
			child.on("error", () => {
				window.clearTimeout(late);
				resolve(null);
			});
			child.on("exit", () => {
				window.clearTimeout(late);
				resolve(false);
				if (this.child !== child) return;
				this.child = null;
				if (worked) void this.reopen();
			});
		});
	}

	/**
	 * Tries an address from outside. Whoever asks for a new address too early can be told for minutes that it doesn't
	 * exist, so the place where it's listed is asked first.
	 */
	private async works(address: string, way: Way): Promise<boolean> {
		const until = Date.now() + PATIENCE;
		if (way.name === "Cloudflare") {
			while (!this.closed && Date.now() < until - PATIENCE / 2 && (await isListed(new URL(address).hostname)) === false) await sleep(1200);
		}
		while (!this.closed && Date.now() < until) {
			try {
				const { status, text } = await requestUrl({ url: `${address}/mark`, throw: false });
				if (status === 200 && text.trim() === this.mark) return true;
			} catch {
				// not yet
			}
			await sleep(1500);
		}
		return false;
	}
}

const sleep = (milliseconds: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

const last = (found: Iterable<RegExpMatchArray>): string | undefined => [...found].pop()?.[0].toLowerCase();

const withHttps = (host: string | undefined): string | undefined => host && `https://${host}`;

/** Asks the name server of the address itself. Null when it can't be asked. */
async function isListed(host: string): Promise<boolean | null> {
	try {
		const [server] = await dns.resolveNs(host.split(".").slice(-2).join("."));
		const [place] = server ? await dns.resolve4(server) : [];
		if (!place) return null;
		const resolver = new dns.Resolver({ timeout: 1500, tries: 1 });
		resolver.setServers([place]);
		return (await resolver.resolve4(host)).length > 0;
	} catch (error) {
		return (error as { code?: string }).code === "ENOTFOUND" ? false : null;
	}
}
