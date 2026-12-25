/*
 * A small web server inside Obsidian. It hands out the players' page and its pictures, and keeps a WebSocket open to
 * every browser. It knows nothing about the game: room.ts does.
 */
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { script, styles } from "players-page";
import { WebSocketServer, type WebSocket } from "ws";
import type { Gallery } from "./gallery";
import html from "./page/index.html";

/** What the page may do in a browser: nothing but talk to this server. */
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
const MOST_PLAYERS = 24;
const LONGEST_MESSAGE = 16_000; // bytes
const BEAT = 25_000; // milliseconds

export class PageServer {
	/** Tells whether an address from outside really leads here. */
	readonly mark = randomBytes(12).toString("base64url");
	private readonly http: Server;
	private readonly sockets = new WebSocketServer({ noServer: true, maxPayload: LONGEST_MESSAGE });
	/** Browsers that answered the last ping. */
	private readonly alive = new WeakSet<WebSocket>();
	private heartbeat = 0;

	constructor(
		private readonly gallery: Gallery,
		/** Somebody opened the page. */
		join: (socket: WebSocket) => void,
	) {
		this.http = createServer((request, response) => void this.answer(request, response));
		this.http.on("upgrade", (request, socket, head) => {
			if (request.url !== "/live" || this.sockets.clients.size >= MOST_PLAYERS) return void socket.destroy();
			this.sockets.handleUpgrade(request, socket, head, (browser) => {
				this.alive.add(browser);
				browser.on("pong", () => this.alive.add(browser));
				join(browser);
			});
		});
	}

	/** Starts, and gives back the port. `everywhere` lets other computers on this network in. */
	open(everywhere: boolean): Promise<number> {
		this.heartbeat = window.setInterval(() => this.beat(), BEAT);
		return new Promise((resolve, reject) => {
			this.http.once("error", reject);
			this.http.listen(0, everywhere ? "0.0.0.0" : "127.0.0.1", () => resolve((this.http.address() as AddressInfo).port));
		});
	}

	/** A line that's silent for too long gets cut on the way, and a phone that's gone doesn't say so. */
	private beat(): void {
		for (const browser of this.sockets.clients) {
			if (!this.alive.delete(browser)) browser.terminate();
			else browser.ping();
		}
	}

	close(): void {
		window.clearInterval(this.heartbeat);
		for (const socket of this.sockets.clients) socket.close();
		this.sockets.close();
		this.http.close();
		this.http.closeAllConnections();
	}

	private async answer({ method, url = "" }: IncomingMessage, response: ServerResponse): Promise<void> {
		const send = (status: number, type: string, body: string | Buffer, more: Record<string, string> = {}) => {
			response.writeHead(status, { ...HEADERS, "Content-Type": type, ...more });
			response.end(body);
		};
		const [path = ""] = url.split("?");
		if (method !== "GET") return send(405, "text/plain", "");
		if (path === "/") return send(200, "text/html; charset=utf-8", html, { "Content-Security-Policy": POLICY });
		if (path === "/page.js") return send(200, "text/javascript; charset=utf-8", script);
		if (path === "/page.css") return send(200, "text/css; charset=utf-8", styles);
		if (path === "/mark") return send(200, "text/plain", this.mark);
		const picture = path.startsWith("/picture/") ? this.gallery.get(path.slice("/picture/".length)) : undefined;
		try {
			// The name of a picture never stands for another one, so a browser may keep it
			if (picture) return send(200, "image/webp", await picture, { "Cache-Control": "private, max-age=3600" });
		} catch {
			// it couldn't be made
		}
		send(404, "text/plain", "");
	}
}
