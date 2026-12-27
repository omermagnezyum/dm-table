import assert from "node:assert/strict";
import { test } from "node:test";
import { cloudflaredPlaces, sshPlaces } from "../src/players/programs";

test("where cloudflared could be on Windows: what the DM typed first, then the PATH, then the usual places", () => {
	const env = { Path: "C:\\Windows\\system32;;D:\\Tools", ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\Kim\\AppData\\Local" };
	assert.deepEqual(cloudflaredPlaces(" E:\\cf\\cloudflared.exe ", env, true), [
		"E:\\cf\\cloudflared.exe",
		"C:\\Windows\\system32\\cloudflared.exe",
		"D:\\Tools\\cloudflared.exe",
		"C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
		"C:\\Program Files\\cloudflared\\cloudflared.exe",
		"C:\\Users\\Kim\\AppData\\Local\\Microsoft\\WinGet\\Links\\cloudflared.exe",
		"C:\\Users\\Kim\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Cloudflare.cloudflared_Microsoft.Winget.Source_8wekyb3d8bbwe\\cloudflared.exe",
	]);
});

test("and on a Mac or Linux, each place once", () => {
	assert.deepEqual(cloudflaredPlaces("", { PATH: "/usr/bin:/bin" }, false), ["/usr/bin/cloudflared", "/bin/cloudflared", "/opt/homebrew/bin/cloudflared", "/usr/local/bin/cloudflared"]);
	assert.deepEqual(cloudflaredPlaces("", {}, false), ["/opt/homebrew/bin/cloudflared", "/usr/local/bin/cloudflared", "/usr/bin/cloudflared"]);
});

test("the ssh that comes with Windows is tried first", () => {
	assert.deepEqual(sshPlaces({ SystemRoot: "C:\\Windows" }, true), ["C:\\Windows\\System32\\OpenSSH\\ssh.exe", "ssh"]);
	assert.deepEqual(sshPlaces({}, false), ["ssh"]);
});
