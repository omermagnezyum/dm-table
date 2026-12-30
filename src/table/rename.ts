/* Maps and pictures keep working when their file, or the folder it's in, gets another name. */
import type { TableData } from "./types";

/** `path` after `before` was renamed to `after`. */
export function followed(path: string, before: string, after: string): string {
	return path === before || path.startsWith(`${before}/`) ? after + path.slice(before.length) : path;
}

/** Changes every path in the data that the new name touches. Tells whether there was one. */
export function rename(data: TableData, before: string, after: string): boolean {
	let found = false;
	const follow = (path: string): string => {
		const now = followed(path, before, after);
		if (now !== path) found = true;
		return now;
	};
	for (const map of Object.values(data.maps)) {
		const path = follow(map.path);
		if (path === map.path) continue;
		delete data.maps[map.path];
		map.path = path;
		data.maps[path] = map;
	}
	for (const creature of [...Object.values(data.creatures), ...Object.values(data.maps).flatMap((map) => map.start?.creatures ?? [])]) {
		if (creature.picture) creature.picture = follow(creature.picture);
	}
	if (data.fight?.map) data.fight.map = follow(data.fight.map);
	const { stage } = data;
	if (stage.show === "faces") {
		for (const face of stage.faces) face.path = follow(face.path);
		stage.speaker = follow(stage.speaker);
		if (stage.before.show !== "nothing") stage.before.path = follow(stage.before.path);
	} else if (stage.show !== "nothing") stage.path = follow(stage.path);
	return found;
}
