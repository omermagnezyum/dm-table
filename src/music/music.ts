/* The music of a scene: its sound files and YouTube links, one after the other, and then from the start again. */
import { Notice } from "obsidian";
import type DmTable from "../main";
import type { Sound } from "../notes/scenes";
import { YouTube } from "./youtube";

export class Music {
	/** Where the YouTube player shows. The side panel puts it in place. */
	readonly holder = createDiv({ cls: "dm-table-video" });
	/** What's in the list, and which of it is on. */
	sounds: Sound[] = [];
	at = 0;
	paused = false;
	private audio: HTMLAudioElement | null = null;
	private readonly youtube: YouTube;
	private listeners = new Set<() => void>();
	private failed = 0;

	constructor(private readonly dm: DmTable) {
		this.youtube = new YouTube(dm.app, this.holder, { start: () => (this.failed = 0), end: () => this.step(1), fail: () => this.fail() });
		dm.register(() => this.youtube.destroy());
	}

	listen(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** What's on now. */
	get current(): Sound | undefined {
		return this.sounds[this.at];
	}

	play(sounds: Sound[], at = 0): void {
		this.silence();
		this.sounds = sounds;
		this.at = at;
		this.paused = false;
		const sound = this.current;
		if (sound && "file" in sound) this.playFile(this.dm.app.vault.getResourcePath(sound.file));
		else if (sound) void this.youtube.play(sound.video, this.dm.settings.volume);
		this.tell();
	}

	private playFile(address: string): void {
		const audio = (this.audio = new Audio(address));
		audio.volume = this.dm.settings.volume / 100;
		audio.loop = this.sounds.length === 1;
		audio.addEventListener("ended", () => this.step(1));
		audio.addEventListener("playing", () => (this.failed = 0));
		audio.addEventListener("error", () => this.audio === audio && this.fail());
		audio.play().catch(() => {}); // stopped before it could start
	}

	/** The next one, or the one before. After the last comes the first. */
	step(by: 1 | -1): void {
		const count = this.sounds.length;
		if (count) this.play(this.sounds, (this.at + by + count) % count);
	}

	pause(): void {
		if (!this.current) return;
		this.paused = !this.paused;
		if (!this.audio) this.youtube.pause(this.paused);
		else if (this.paused) this.audio.pause();
		else void this.audio.play();
		this.tell();
	}

	stop(): void {
		this.silence();
		this.sounds = [];
		this.tell();
	}

	setVolume(volume: number): void {
		this.dm.settings.volume = volume;
		if (this.audio) this.audio.volume = volume / 100;
		else this.youtube.setVolume(volume);
		void this.dm.save();
	}

	private silence(): void {
		this.audio?.pause();
		this.audio = null;
		this.youtube.stop();
	}

	/** This one won't play: on to the next, unless none of them do. */
	private fail(): void {
		new Notice(`“${this.current?.name ?? "This"}” won't play here.`);
		if (++this.failed < this.sounds.length) this.step(1);
		else {
			this.failed = 0;
			this.stop();
		}
	}

	private tell(): void {
		for (const listener of [...this.listeners]) listener();
	}
}
