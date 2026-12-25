/*
 * A window that's covered by another one stops drawing, and its timers slow down. The players' screen has to go on: it
 * may be on a stream while the DM has something else in front of it. So Electron, which Obsidian runs on, is asked not
 * to put the window to sleep. Obsidian gives no official way to do this. Where it doesn't work, nothing else breaks.
 */

interface Contents {
	backgroundThrottling?: boolean;
	setBackgroundThrottling?: (on: boolean) => void;
}

/** Keeps a window awake. Gives back a function that lets it sleep again. */
export function keepAwake(win: Window): () => void {
	try {
		const { electronWindow } = win as { electronWindow?: { webContents?: Contents } };
		const contents = electronWindow?.webContents;
		if (!contents?.setBackgroundThrottling) return () => {};
		const before = contents.backgroundThrottling ?? true;
		contents.setBackgroundThrottling(false);
		return () => {
			try {
				contents.setBackgroundThrottling?.(before);
			} catch {
				// the window is gone
			}
		};
	} catch {
		return () => {};
	}
}
