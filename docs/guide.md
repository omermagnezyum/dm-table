# The guide

- [The map](#the-map)
- [Who's on it](#whos-on-it)
- [Fog](#fog)
- [Fights](#fights)
- [Starting over](#starting-over)
- [Practice](#practice)
- [The players' screen](#the-players-screen)
- [Players online](#players-online)
- [Your session note](#your-session-note)
- [Questions](#questions)

## The map

Open a map in any of these ways:

- Click the dice in the left bar and paste a picture.
- Drop a picture on the map tab.
- Right-click a picture in your vault and choose *Open as battle map*.
- Click a map in the table of your session note.

DM Table finds the squares by itself. It looks for a size in the file's name (`Cave 24x16.jpg`), then for grid lines on the picture. If it got them wrong, pick the grid tool and drag a box over 3 × 3 squares of the map.

| Tool | Key | |
| --- | --- | --- |
| Move | <kbd>V</kbd> | Drag a token. Drag over empty ground to pick several. |
| Add | <kbd>N</kbd> | Characters and monsters |
| Measure | <kbd>R</kbd> | Drag, or press once at each end. |
| Spell area | <kbd>A</kbd> | Circle, cone, line or square. Start on a token, and a circle moves along with it. |
| Point | <kbd>P</kbd> | Shows everybody a spot. |
| Fog | <kbd>F</kbd> | Hides what the party hasn't seen. |
| Grid | <kbd>G</kbd> | Lines up the squares with the picture. |

Drag with the right mouse button to move the view, and scroll to zoom. <kbd>0</kbd> shows the whole map. The arrow keys move whoever is picked, <kbd>Delete</kbd> takes them off the map, and <kbd>Ctrl</kbd>+<kbd>Z</kbd> takes back what you did, or what a player did.

Right-click a token to hide it, rename it, or give it another size, picture or condition. Right-click the ground to remove a spell area, to add somebody, or to let the players see only part of the map.

## Who's on it

**Your party:** write down their names once, and they're one click away on every map. Hit points are optional.

**Monsters:** type them the way you would say them.

| You type | You get |
| --- | --- |
| `3 goblins` | Three goblins, numbered |
| `ogre 80hp` | An ogre with 80 hit points |
| `bandit x4, bandit captain` | Four bandits and their captain |

The last three kinds you added stay next to the field. One click adds one more.

Their numbers come from the first of these that knows them:

1. a note in your vault with that name: its properties `hp`, `ac`, `dex` and `size`, or its `statblock`
2. the bestiary of Fantasy Statblocks, if you use that plugin
3. the System Reference Document. Choose the 2014 or the 2024 rules in the settings.

Pictures come from your notes too: a property like `portrait: "[[Asha.png]]"`, or the first picture in the note.

## Fog

Pick the fog tool and turn it on. The map goes dark, and opens up around the party as they walk. What they've seen stays open.

Drag a box to open a room by hand, or to cover it again. Squares that you covered stay dark, also when somebody stands next to them. Set how far the party sees to 0 to do everything by hand.

You still see through the fog. The players don't, and their page never receives what's under it.

## Fights

Click *Fight with everyone on the map*, or type who's fighting in the side panel. The monsters roll by themselves. Type what your players rolled, and start.

- *Next turn* skips whoever is down.
- Click a name for hit points and conditions. In a field for hit points, <kbd>Enter</kbd> is damage and <kbd>Shift</kbd>+<kbd>Enter</kbd> is healing.
- Drag a name to put it somewhere else in the order.
- Monsters with the same name share a turn. You can switch that off in the settings, and set a clock for every turn there.
- The players see whose turn it is, and the next two. Rename a monster if its name gives too much away: right-click its token.
- The command *Long rest* gives the party all their hit points back. Give the commands you use most a key in *Settings → Hotkeys*.

## Starting over

Did you try things out, or will another group play the same maps? Click the round arrow beside *Undo*, or use the command *Reset maps and fights*. You choose what goes back:

- **Every map** is the way you prepared it. Tokens stand where they stood, whoever came later is gone, whoever you took off is back, and the fog closes again.
- **Fight, hit points and conditions:** the fight ends, and everybody is well again.

You're preparing a map until the players can see it, or until there's a fight on it. From then on it's the game, until you leave the map alone for a few hours. Whatever you change on it later is part of the next start.

<kbd>Ctrl</kbd>+<kbd>Z</kbd> takes a reset back, too.

## Practice

Use the command *Practice*, or click the name of the map and choose it there. Then try whatever you like: move everybody, start a fight, show things to the players. *Practice* stands above the map until you click it, and you choose whether everything goes back to how it was. A new map picture stays in your vault either way.

## The players' screen

*Show to the players* opens a window that's meant for them. Drag it to your TV or your second monitor, and double-click it to fill the screen.

For a stream, share that window. It goes on when something else covers it, but not when you minimize it.

*Black screen* hides everything until you're ready.

**Who's talking** shows up to five people side by side, on their screen and on their own page. Choose them one by one, and click whoever talks: that one lights up. Right-click somebody to let them leave. The names you see are only for you.

It offers everybody with a picture: characters and monsters in the game, notes with a property like `portrait`, and any other picture in your vault.

## Players online

Click *Invite players*, and send them the link that's on your clipboard. They choose their character, and can then

- move it, on their own turn if there's a fight
- measure, point, and put down the area of a spell
- see and change their own hit points
- end their turn.

The lock in the side panel stops everybody from moving for a moment.

**The link comes from one of two free services.** localhost.run works without installing anything, but it can be slow, and its links change after a while. Links from Cloudflare are steadier. For those, install their program once:

- Windows: `winget install --id Cloudflare.cloudflared`
- Mac: `brew install cloudflared`
- Linux: see [Cloudflare's downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)

Then restart Obsidian. DM Table finds the program by itself. Cloudflare offers these links for testing, and doesn't promise that they always work.

**If a link doesn't work,** wait half a minute and try it once more: a new address needs time to become known. Still nothing? Close the page and invite your players again, and check whether a VPN or a firewall is in the way.

**With everybody at home,** *On this Wi-Fi only* is faster, and nothing leaves your network. Windows may ask whether Obsidian may use the network: say yes.

## Your session note

Any note with headings will do. Under a heading, DM Table finds

- **pictures** in the note: `![[Tavern.jpg]]`. A name with "map" or a size in it opens as a battle map.
- **music:** sound files, and links to YouTube.
- **fights:** a line like `Fight: 3 goblins, ogre`, or an `encounter` block of the Initiative Tracker plugin.

The scenes show in the side panel, so you can read other notes while you play. For a table in the note itself, add a `dm-table` block. It lists the headings below it. If you put it under a heading, it lists only what belongs to that heading.

If it picks the wrong headings, say which level you want:

````markdown
```dm-table
level: 3
```
````

## Questions

**Where are my maps saved?** The pictures are in your vault, where your attachments go. Tokens, fog and fights are in the plugin's `data.json`, so they come along when you sync your plugins.

**Can I prepare a map before the game?** Yes. The players keep seeing what you showed them last, until you click *Show to the players*.

**Can my players roll dice in it?** No. Use a dice bot in Discord, real dice, or the Dice Roller plugin.

**Does it work with another game than D&D?** The maps, the screen and the link do. Set the feet per square in the settings. The rules for initiative and the conditions are those of D&D's fifth edition.
