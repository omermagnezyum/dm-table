/* Who's talking: a few people side by side on the players' screen, and one of them stands out. */
import type { Face, Stage } from "./types";

/** More faces than this get too small for a screen across the room. */
export const MOST_FACES = 5;

/** Puts somebody next to the others. The first one starts talking. */
export function addFace(stage: Stage, face: Face): Stage {
	if (stage.show !== "faces") return { show: "faces", faces: [face], speaker: face.path, before: stage };
	if (stage.faces.length >= MOST_FACES || stage.faces.some(({ path }) => path === face.path)) return stage;
	return { ...stage, faces: [...stage.faces, face] };
}

/** Somebody leaves. After the last one, the players see what they saw before. */
export function removeFace(stage: Stage, path: string): Stage {
	if (stage.show !== "faces") return stage;
	const faces = stage.faces.filter((face) => face.path !== path);
	if (!faces[0]) return stage.before;
	return { ...stage, faces, speaker: stage.speaker === path ? faces[0].path : stage.speaker };
}
