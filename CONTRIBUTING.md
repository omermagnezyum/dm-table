# Contributing

Bug reports, ideas and pull requests are welcome. For a bigger change, open an issue first, so we can talk about it before you spend an evening on it.

DM Table should stay easy to explain: *paste a map, invite your players, play.* A new feature has to be worth the button it needs.

## Try your changes

You need [Node.js](https://nodejs.org) 22 or later.

```bash
npm install
npm run dev
```

This builds the plugin into the `example` folder, again after every change. Open that folder as a vault in Obsidian, trust it, and you're in. After a change, turn DM Table off and on, or install the [Hot Reload](https://github.com/pjeby/hot-reload) plugin in that vault.

Before you open a pull request:

```bash
npm run lint    # Obsidian's own rules for plugins
npm test        # the rules of the game
npm run build   # types, and the version for a release
```

## Find your way

[docs/how-it-works.md](docs/how-it-works.md) explains the idea in five minutes. In short:

| Folder | What's in it |
| --- | --- |
| `src/table` | The game itself: creatures, maps, fights, fog, and what the players may know. Plain data and rules. |
| `src/geometry` | Measuring, spell areas, finding the squares of a map |
| `src/draw` | Drawing a map on a canvas |
| `src/tools` | A map you can use, and the tools that the DM and the players share |
| `src/map` | The map tab |
| `src/panel` | The side panel |
| `src/notes` | Reading scenes and creatures from the vault |
| `src/players` | The second window, the web server and the link. `page` is what runs in a player's browser. |
| `src/music`, `src/ui` | Music, and small pieces of interface |

`table`, `geometry`, `draw` and `tools` don't use Obsidian, because they also run in the players' browser. Please keep it that way.

A few good places to start: a condition is one line in `src/table/creatures.ts`, a spell shape is a `case` in `src/geometry/areas.ts`, and a tool is a small class in `src/tools/tools.ts`.

## Make a release

1. `npm version patch` (or `minor`, or `major`). This updates `manifest.json` and `versions.json`, and makes a tag.
2. `git push --follow-tags`

GitHub then builds the plugin and drafts a release with the files. Read it, write what's new, and publish it. Obsidian picks it up from there.
