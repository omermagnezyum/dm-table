/*
 * YouTube's own player, for the links in a session note. It stays visible while it plays: YouTube asks for that.
 * It's told what to do with messages: https://developers.google.com/youtube/iframe_api_reference
 */
import { Component, MarkdownRenderer, type App } from "obsidian";

type Said = { event?: string; info?: unknown };

const ENDED = 0;
const PLAYING = 1;

export class YouTube {
	private frame: HTMLIFrameElement | null = null;
	private hello = 0;

	constructor(
		private readonly app: App,
		private readonly holder: HTMLElement,
		private readonly on: { start: () => void; end: () => void; fail: () => void },
	) {
		window.addEventListener("message", this.hear);
	}

	async play(id: string, volume: number): Promise<void> {
		this.stop();
		const frame = await this.makeFrame(id);
		this.frame = frame;
		this.holder.append(frame);
		// The player only talks to a page that has said hello, and it takes a moment to listen
		let tries = 0;
		this.hello = window.setInterval(() => {
			if (++tries > 40) return window.clearInterval(this.hello);
			this.say({ event: "listening", id: "dm-table" });
			this.setVolume(volume);
		}, 250);
	}

	/** Obsidian knows how to show a video from YouTube, so it makes the frame. */
	private async makeFrame(id: string): Promise<HTMLIFrameElement> {
		const made = createDiv();
		const component = new Component();
		await MarkdownRenderer.render(this.app, `![](https://www.youtube.com/watch?v=${id})`, made, "", component);
		const frame = made.querySelector("iframe") ?? createEl("iframe", { attr: { src: `https://www.youtube-nocookie.com/embed/${id}` } });
		const address = new URL(frame.src);
		for (const [key, value] of Object.entries({ autoplay: "1", enablejsapi: "1", playsinline: "1", rel: "0" })) address.searchParams.set(key, value);
		frame.src = address.href;
		frame.setAttribute("allow", "autoplay; encrypted-media");
		frame.title = "Music";
		frame.remove();
		return frame;
	}

	setVolume(volume: number): void {
		this.command("setVolume", volume);
	}

	pause(on: boolean): void {
		this.command(on ? "pauseVideo" : "playVideo");
	}

	stop(): void {
		window.clearInterval(this.hello);
		this.frame?.remove();
		this.frame = null;
	}

	destroy(): void {
		this.stop();
		window.removeEventListener("message", this.hear);
	}

	private command(func: string, ...args: unknown[]): void {
		this.say({ event: "command", id: "dm-table", func, args });
	}

	private say(message: unknown): void {
		this.frame?.contentWindow?.postMessage(JSON.stringify(message), "*");
	}

	private hear = (event: MessageEvent<unknown>): void => {
		if (!this.frame || event.source !== this.frame.contentWindow || typeof event.data !== "string") return;
		let said: Said;
		try {
			said = JSON.parse(event.data) as Said;
		} catch {
			return;
		}
		window.clearInterval(this.hello);
		if (said.event === "onError") this.on.fail();
		const state = said.event === "onStateChange" ? said.info : (said.info as { playerState?: number } | null)?.playerState;
		if (state === PLAYING) this.on.start();
		if (state === ENDED) this.on.end();
	};
}
