import assert from "node:assert/strict";
import { test } from "node:test";
import { plain, readContents, readEncounter, readScenes, videoId } from "../src/notes/markdown";

const note = `---
tags: session
---
# Session 1

\`\`\`dm-table
\`\`\`

## Recap
What happened before.

## The tavern
They meet **Old Maud** at the [[Green Boar|Boar]]. She has a job.
![[Tavern.jpg|300]] ![[tavern noise.mp3]]
\`\`\`
## not a heading
\`\`\`

### Upstairs
![](attic%20room.png)

## The road
> [!note] Read aloud
> The rain has stopped.

[Rain on leaves](https://www.youtube.com/watch?v=abcdefghijk&t=5)
- **Fight:** 3 [[Goblin]]s 7hp, ogre
`;

test("every heading under the block is a scene, with everything below it", () => {
	const scenes = readScenes(note, 5);
	assert.deepEqual(scenes.map((scene) => scene.title), ["Recap", "The tavern", "The road"]);
	assert.ok(scenes[1]!.text.includes("Upstairs"));
	assert.deepEqual(readScenes(note).map((scene) => scene.title), ["Recap", "The tavern", "The road"]);
	assert.deepEqual(readScenes(note, undefined, 3).map((scene) => scene.title), ["Upstairs"]);
});

test("a block under a heading lists only what belongs to that heading", () => {
	const text = "# S\n## Prep\nx\n## Scenes\nBLOCK\n### A\n### B\n## Loot\n### C";
	assert.deepEqual(readScenes(text, 4).map((scene) => scene.title), ["A", "B"]);
	const flat = "## Tonight\nBLOCK\n## A\n## B";
	assert.deepEqual(readScenes(flat, 1).map((scene) => scene.title), ["A", "B"]);
});

test("pictures, music and fights are read as they are", () => {
	const [, tavern, road] = readScenes(note).map((scene) => readContents(scene.text));
	assert.equal(tavern!.summary, "They meet Old Maud at the Boar. She has a job.");
	assert.deepEqual(tavern!.links, [
		{ target: "Green Boar", shown: false },
		{ target: "Tavern.jpg", shown: true },
		{ target: "tavern noise.mp3", shown: true },
		{ target: "attic room.png", shown: true },
	]);
	assert.equal(road!.summary, "The rain has stopped.");
	assert.deepEqual(road!.videos, [{ id: "abcdefghijk", name: "Rain on leaves" }]);
	assert.deepEqual(road!.fights, [[{ name: "Goblins", count: 3, hp: 7 }, { name: "ogre", count: 1 }]]);
});

test("encounter blocks of Initiative Tracker", () => {
	const text = readContents("```encounter\nname: Ambush\ncreatures:\n  - 3: Goblin\n```\n").encounters;
	assert.deepEqual(text, ["name: Ambush\ncreatures:\n  - 3: Goblin\n"]);
	const creatures = [{ 3: "Goblin" }, "Ogre, 59, 11", ["Wolf", 11, 13], { creature: "Goblin", name: "Boss", hp: 12 }, { 2: ["Bat", 1] }, { "1d1": "Rat" }];
	assert.deepEqual(readEncounter({ creatures }), [
		{ name: "Goblin", count: 3 },
		{ name: "Ogre", count: 1, hp: 59, ac: 11 },
		{ name: "Wolf", count: 1, hp: 11, ac: 13 },
		{ name: "Boss", count: 1, hp: 12 },
		{ name: "Bat", count: 2, hp: 1 },
		{ name: "Rat", count: 1 },
	]);
	assert.deepEqual(readEncounter(null), []);
});

test("text without its Markdown", () => {
	assert.equal(plain("- [ ] *Slowly*, the **door** opens ([[Door|a door]])"), "Slowly, the door opens (a door)");
	assert.equal(videoId("https://youtu.be/abcdefghijk?si=1"), "abcdefghijk");
	assert.equal(videoId("https://example.com/watch?v=abcdefghijk"), undefined);
});
