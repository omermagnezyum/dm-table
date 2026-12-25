/* The settings, and their tab. */
import { Platform, PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import type { Diagonals } from "./geometry/measure";
import type DmTable from "./main";
import type { Edition } from "./notes/stats";
import { PartyEditor } from "./ui/party-editor";

export interface Settings {
	/** Whose numbers a goblin gets when the vault has none. */
	edition: Edition;
	diagonals: Diagonals;
	feetPerSquare: number;
	/** Monsters with the same name take their turn together. */
	sharedTurns: boolean;
	/** Seconds per turn. 0 is no clock. */
	turnSeconds: number;
	/** In a fight, players can move only on their own turn. */
	waitForTurn: boolean;
	/** Players can end their own turn. */
	playersPass: boolean;
	/** From 0 to 100. */
	volume: number;
	/** Where cloudflared is, if it isn't in one of the usual places. */
	cloudflared: string;
}

export const DEFAULT_SETTINGS: Settings = {
	edition: "2024",
	diagonals: "5",
	feetPerSquare: 5,
	sharedTurns: true,
	turnSeconds: 0,
	waitForTurn: true,
	playersPass: true,
	volume: 50,
	cloudflared: "",
};

export class SettingsTab extends PluginSettingTab {
	icon = "dices";

	constructor(private readonly dm: DmTable) {
		super(dm.app, dm);
	}

	getSettingDefinitions(): SettingDefinitionItem<keyof Settings>[] {
		const party = this.dm.table.party.map((character) => character.name).join(", ");
		return [
			{
				name: "Party",
				desc: party || "The characters of your players. They get a token each.",
				action: () => new PartyEditor(this.dm, () => this.update()).open(),
			},
			{
				name: "Rules",
				desc: "When you type “3 goblins” and your vault doesn't know them, their numbers come from this rulebook.",
				control: { type: "dropdown", key: "edition", options: { "2024": "2024 (SRD 5.2)", "2014": "2014 (SRD 5.1)" } },
			},
			{
				type: "group",
				heading: "Map",
				items: [
					{
						name: "Diagonals",
						desc: "How a diagonal step is counted.",
						control: { type: "dropdown", key: "diagonals", options: { "5": "5 feet each", "5-10": "5 feet, then 10", straight: "As the crow flies" } },
					},
					{
						name: "Feet per square",
						control: { type: "number", key: "feetPerSquare", min: 1, max: 1000, validate: (feet) => (feet > 0 ? undefined : "Use a number above 0.") },
					},
				],
			},
			{
				type: "group",
				heading: "Fights",
				items: [
					{
						name: "Monsters with the same name share a turn",
						desc: "Three goblins roll once and act together.",
						control: { type: "toggle", key: "sharedTurns" },
					},
					{
						name: "Seconds per turn",
						desc: "A clock for every turn. 0 means there is none.",
						control: { type: "number", key: "turnSeconds", min: 0, max: 3600 },
					},
				],
			},
			{
				type: "group",
				heading: "Players online",
				items: [
					{
						name: "In a fight, move only on your turn",
						desc: "Outside a fight, players move their own character whenever they like.",
						control: { type: "toggle", key: "waitForTurn" },
					},
					{
						name: "Players can end their turn",
						control: { type: "toggle", key: "playersPass" },
					},
					{
						name: "Where cloudflared is",
						desc: "Only if you installed it in an unusual place. With this free program from Cloudflare, links are steadier.",
						control: { type: "text", key: "cloudflared", placeholder: Platform.isWin ? "C:\\Tools\\cloudflared.exe" : "/usr/local/bin/cloudflared" },
					},
				],
			},
		];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		Object.assign(this.dm.settings, { [key]: value });
		await this.dm.save();
		this.dm.table.tell(); // distances and the clock may look different now
	}
}
