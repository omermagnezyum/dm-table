/*
 * The page players open from the DM's link. It runs in their browser, on a computer or a phone, and talks to the DM's
 * Obsidian over a WebSocket. It only knows what it's told: see messages.ts.
 */
import type { AreaShape } from "../../table/types";
import { letters } from "../../table/view";
import { AreaTool, MoveTool, PointTool, RulerTool } from "../../tools/tools";
import type { Tool } from "../../tools/board";
import type { FromPlayer, PartyMember, ToPlayer } from "../messages";
import { PlayerBoard, type View } from "./player-board";

const get = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The end of the link. A browser never sends this part to a server by itself. */
const key = location.hash.slice(1);

let socket: WebSocket | null = null;
let tries = 0;
let party: PartyMember[] = [];
let view: View | null = null;
let me = remembered();
/** When this turn's time is up, by this browser's clock. */
let ends = 0;

const board = new PlayerBoard(get("map"), send, say);
const tools: Record<string, Tool> = {
	move: new MoveTool(board, { pickSeveral: false }),
	ruler: new RulerTool(board),
	area: new AreaTool(board),
	point: new PointTool(board),
};

/* Talking to the DM's computer */

function send(message: FromPlayer): void {
	if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function connect(): void {
	let welcome = false;
	socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live`);
	socket.onopen = () => send({ say: "hello", key, character: me });
	socket.onmessage = ({ data }) => {
		welcome = true;
		tries = 0;
		hear(JSON.parse(String(data)) as ToPlayer);
	};
	socket.onclose = () => {
		if (!socket) return; // the DM closed the table
		tries++;
		if (!welcome && tries > 4) return say("This link doesn't work any more. Ask your DM for a new one.", true);
		say("Connecting…", true);
		window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries));
	};
}

function hear(message: ToPlayer): void {
	switch (message.say) {
		case "party":
			party = message.party;
			return drawParty();
		case "view":
			view = message;
			ends = message.fight?.clock ? performance.now() + message.fight.clock.left : 0;
			return draw(message);
		case "ruler":
			if (message.ruler) board.rulers.set(message.who, message.ruler);
			else board.rulers.delete(message.who);
			return board.redraw();
		case "ping":
			return board.ping(message.at, message.color, message.name);
		case "no":
			board.takeBack();
			return say(message.why);
		case "bye":
			socket = null;
			return say("Your DM closed the table. See you next time!", true);
	}
}

/* What's on the screen */

function draw(now: View): void {
	const { show, picture, me: mine } = now;
	get("word").hidden = true;
	get("map").hidden = show !== "map";
	get("nothing").hidden = show !== "nothing";
	const image = get<HTMLImageElement>("picture");
	image.hidden = show !== "picture";
	if (picture && !image.src.endsWith(picture)) image.src = `picture/${picture}`;
	drawFaces(now);
	board.show(now);
	for (const button of document.querySelectorAll<HTMLButtonElement>("#tools button")) button.disabled = show !== "map";
	get("tools").hidden = show !== "map";

	const hp = get("hp");
	hp.hidden = mine.maxHp === undefined;
	hp.textContent = `HP ${mine.hp}/${mine.maxHp}`;
	if (hp.hidden) get("hp-form").hidden = true;
	get("done").hidden = !mine.mayPass;
	document.title = mine.mayPass ? "Your turn!" : "The table";
	drawTurns(now);
}

/** People side by side. Their pictures stay when somebody else starts talking. */
function drawFaces({ show, faces = [] }: View): void {
	const row = get("faces");
	row.hidden = show !== "faces";
	if (row.hidden) return;
	const images = faces.map(({ picture, speaks }, i) => {
		const before = row.children[i] as HTMLImageElement | undefined;
		const image = before?.dataset.id === picture ? before : new Image();
		if (image !== before) {
			image.dataset.id = picture;
			image.alt = "";
			image.src = `picture/${picture}`;
		}
		image.classList.toggle("is-speaking", speaks);
		return image;
	});
	row.replaceChildren(...images);
}

function drawTurns({ fight }: View): void {
	const strip = get("turns");
	strip.hidden = !fight?.turns.length;
	strip.querySelectorAll("div").forEach((turn, i) => {
		const name = fight?.turns[i]?.name;
		turn.hidden = !name;
		turn.querySelector("b")!.textContent = name ?? "";
	});
	strip.querySelector("time")!.hidden = !fight?.clock;
	drawClock();
}

function drawClock(): void {
	const clock = view?.fight?.clock;
	if (!clock) return;
	const seconds = Math.ceil(Math.max(0, clock.running ? ends - performance.now() : clock.left) / 1000);
	const time = document.querySelector("time")!;
	time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
	time.classList.toggle("is-late", seconds <= 5);
}

/** A short message over the bar. */
let wordTimer = 0;
function say(text: string, stays = false): void {
	const word = get("word");
	word.textContent = text;
	word.hidden = false;
	window.clearTimeout(wordTimer);
	if (!stays) wordTimer = window.setTimeout(() => (word.hidden = true), 3500);
}

/* Choosing a character */

function drawParty(): void {
	const list = get("party");
	list.replaceChildren(
		...party.map((member) => {
			const button = get<HTMLTemplateElement>("member").content.cloneNode(true) as DocumentFragment;
			const element = button.querySelector("button")!;
			drawFace(element, member);
			element.querySelector("span")!.textContent = member.taken && member.id !== me ? "Somebody's here" : "";
			element.addEventListener("click", () => play(member.id));
			return button;
		}),
	);
	const mine = party.find((member) => member.id === me);
	if (me && !mine) me = "";
	drawFace(get("who"), mine ?? { id: "", name: "Watching", color: "", taken: false });
	board.color = mine?.color ?? "#ffe08a";
	board.me = me;
	if (!mine && !watching && !get<HTMLDialogElement>("choose").open) get<HTMLDialogElement>("choose").showModal();
}

function drawFace(element: HTMLElement, { name, color, picture }: PartyMember): void {
	const face = element.querySelector("i")!;
	face.style.setProperty("--color", color);
	face.style.backgroundImage = picture ? `url("picture/${picture}")` : "";
	face.textContent = picture || !color ? "" : letters(name);
	element.querySelector("b")!.textContent = name;
}

let watching = false;
function play(id: string): void {
	me = id;
	watching = !id;
	board.me = id;
	history.replaceState({ character: id }, "");
	get<HTMLDialogElement>("choose").close();
	send({ say: "play", character: id });
	drawParty();
	board.findMe();
}

/** Who they played in this tab before it was loaded again. */
function remembered(): string {
	return (history.state as { character?: string } | null)?.character ?? "";
}

/* The tools */

function pick(name: string): void {
	board.stopTool();
	board.tool = tools[name] ?? null;
	board.showCursor();
	if (name !== "ruler") board.measure(null, true);
	for (const button of document.querySelectorAll<HTMLElement>("[data-tool]")) button.classList.toggle("is-on", button.dataset.tool === name);
	get("area-options").hidden = name !== "area";
	drawAreaOptions();
}

function drawAreaOptions(): void {
	const { shape, feet } = tools.area as AreaTool;
	for (const button of document.querySelectorAll<HTMLElement>("[data-shape]")) button.classList.toggle("is-on", button.dataset.shape === shape);
	get<HTMLInputElement>("feet").value = String(feet[shape]);
}

for (const button of document.querySelectorAll<HTMLElement>("[data-tool]")) button.addEventListener("click", () => pick(button.dataset.tool!));
for (const button of document.querySelectorAll<HTMLElement>("[data-shape]")) {
	button.addEventListener("click", () => {
		(tools.area as AreaTool).shape = button.dataset.shape as AreaShape;
		drawAreaOptions();
	});
}
get("feet").addEventListener("change", () => {
	const area = tools.area as AreaTool;
	area.feet[area.shape] = Math.min(300, Math.max(5, Number(get<HTMLInputElement>("feet").value) || 5));
	drawAreaOptions();
});
// Dragging an area changes its size, and the field follows
for (const type of ["pointermove", "pointerup"]) get("map").addEventListener(type, () => board.tool === tools.area && drawAreaOptions());
get("remove-area").addEventListener("click", () => send({ say: "area", area: null }));
get("find").addEventListener("click", () => board.findMe());
get("who").addEventListener("click", () => get<HTMLDialogElement>("choose").showModal());
get("watch").addEventListener("click", () => play(""));
get("done").addEventListener("click", () => send({ say: "done" }));
get("hp").addEventListener("click", () => {
	const form = get("hp-form");
	form.hidden = !form.hidden;
	get("hp").setAttribute("aria-expanded", String(!form.hidden));
	if (!form.hidden) get("amount").focus();
});
get<HTMLFormElement>("hp-form").addEventListener("submit", (event) => {
	event.preventDefault();
	const amount = Math.abs(Number(get<HTMLInputElement>("amount").value));
	const heals = (event.submitter as HTMLButtonElement | null)?.value === "heal";
	if (amount) send({ say: "hurt", damage: heals ? -amount : amount });
	get<HTMLInputElement>("amount").value = "";
	get("hp-form").hidden = true;
	get("hp").setAttribute("aria-expanded", "false");
});

const KEYS: Record<string, () => void> = {
	v: () => pick("move"),
	r: () => pick("ruler"),
	a: () => pick("area"),
	p: () => pick("point"),
	0: () => board.findMe(),
	Escape: () => (board.busy ? board.stopTool() : pick("move")),
	ArrowLeft: () => step(-1, 0),
	ArrowRight: () => step(1, 0),
	ArrowUp: () => step(0, -1),
	ArrowDown: () => step(0, 1),
};
document.addEventListener("keydown", (event) => {
	if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || get<HTMLDialogElement>("choose").open) return;
	const run = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
	if (!run) return;
	event.preventDefault();
	run();
});

/** The arrow keys walk, one square at a time. */
function step(x: number, y: number): void {
	const { token } = board;
	if (!token) return;
	if (board.mayMove(token)) board.moveTokens({ [token.id]: { x: token.x + x, y: token.y + y } });
	else board.refuse(token);
}

/* Off we go */

new ResizeObserver(() => board.resize()).observe(get("map"));
window.setInterval(drawClock, 250);
get<HTMLDialogElement>("choose").addEventListener("cancel", () => (watching = true));
board.resize();
pick("move");
if (key) connect();
else say("This link isn't complete. Ask your DM to send it again.", true);
