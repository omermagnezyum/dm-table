/*
 * Where the programs that make a link could be. These are only names to try: the first one that starts is used, so nobody
 * has to look around on the disk.
 */
import { posix, win32 } from "node:path";

type Environment = Record<string, string | undefined>;

/** Obsidian doesn't always know the PATH of the terminal, so the usual places are in the list too. `own` is what the DM typed. */
export function cloudflaredPlaces(own: string, env: Environment, windows: boolean): string[] {
	const path = windows ? win32 : posix;
	const folders = (env.PATH ?? env.Path ?? "").split(path.delimiter);
	if (windows) {
		for (const programs of [env["ProgramFiles(x86)"], env.ProgramFiles]) if (programs) folders.push(path.join(programs, "cloudflared"));
		const winget = env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Microsoft", "WinGet");
		if (winget) folders.push(path.join(winget, "Links"), path.join(winget, "Packages", "Cloudflare.cloudflared_Microsoft.Winget.Source_8wekyb3d8bbwe"));
	} else folders.push("/opt/homebrew/bin", "/usr/local/bin", "/usr/bin");
	const name = windows ? "cloudflared.exe" : "cloudflared";
	return [...new Set([own.trim(), ...folders.filter(Boolean).map((folder) => path.join(folder, name))])].filter(Boolean);
}

/** Windows has its own ssh, in a place that programs don't always find by its name. */
export function sshPlaces(env: Environment, windows: boolean): string[] {
	return windows && env.SystemRoot ? [win32.join(env.SystemRoot, "System32", "OpenSSH", "ssh.exe"), "ssh"] : ["ssh"];
}
