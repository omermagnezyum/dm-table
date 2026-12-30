# DM Table

Run your tabletop game from Obsidian. Paste a battle map, move tokens, show pictures on a second screen, and send your players a link so they can move their own characters.

![A battle map in Obsidian, next to the phone of a player who moves her own character](docs/images/demo.gif)

## Start in a minute

1. Install **DM Table** from *Settings → Community plugins → Browse*, and turn it on.
2. Click the dice in the bar on the left, and paste a map with <kbd>Ctrl</kbd>+<kbd>V</kbd>. Its squares are found for you.
3. Say who's there: first your party, then `3 goblins, ogre`.

**Around a table?** Click *Show to the players*, and drag the new window to your TV.

**Online?** Click *Invite players*, and send them the link. They need no account and no app.

## What it does

- **Maps** from any picture: tokens, fog that opens up as the party walks, a ruler, spell areas, hidden monsters.
- **Fights:** initiative, hit points and conditions. Drag a name to change the order.
- **A screen for the players,** on a TV, a second monitor or a stream. It shows pictures, the map, who's talking and whose turn it is, and never your notes.
- **A page for the players,** on a computer or a phone, where they move their own character, measure and point.
- **Your session note becomes the remote.** Every heading is a scene, with the pictures, music and fights under it.

Want to try it out first? *Practice* lets you do anything, and then puts it all back.

An empty vault is enough. If yours has more in it, DM Table uses that: a note called *Asha* gives Asha her portrait and her hit points, and [Fantasy Statblocks](https://github.com/obsidian-ttrpg-community/fantasy-statblocks) gives your monsters their numbers.

## Your session note

Put this at the top of a note, or use the command *Insert a table of scenes*:

````markdown
```dm-table
```
````

![A session note with a table of its scenes: pictures to show, music to play and fights to run](docs/images/note.png)

Click a picture and the players see it. Click a fight and the monsters are on the map. The table reads your note, so there's nothing to keep up to date.

**[The guide](docs/guide.md)** has the rest: fog, keys, streaming, and what to do when a link doesn't work. The folder [`example`](example) is a small vault to try things in.

## What goes over the internet

DM Table has no server, no account and no tracking. Your notes and maps stay on your computer, until you use one of these:

| You click | What happens |
| --- | --- |
| *Invite players → Over the internet* | DM Table opens a small web page on your computer, and a tunnel gives it a temporary address. That's [Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) if you have installed their free program `cloudflared`, and otherwise [localhost.run](https://localhost.run), through the `ssh` that comes with your computer. What your players see passes through that service. It ends when you close the page or Obsidian. |
| *Invite players → On this Wi-Fi only* | The same page, for devices on your own network. |
| A YouTube link in a scene | It plays in YouTube's own player. |

Only for that link, DM Table starts another program: `cloudflared` or `ssh`, from the folders where programs usually are. It doesn't read or change any file outside your vault.

Whoever has the link can join, so send it to your players only. They get the part of the map their characters have seen, and nothing about what's hidden: not even by looking into the page.

## What it doesn't do

There are no dice, no character sheets, and no walls or lighting. It works on computers, not in Obsidian's mobile app. Players can use any device with a browser.

## Help and ideas

Something's wrong, or missing? [Open an issue](https://github.com/omermagnezyum/dm-table/issues). Want to change it yourself? The code is meant to be read: start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The map, the pictures and the sound in `example` were made for this project, and are under the same license. The icons on the players' page are from [Lucide](https://lucide.dev) (ISC).

This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at <https://dnd.wizards.com/resources/systems-reference-document>. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

DM Table was written with the help of [Claude](https://claude.ai).
