# typedoc-plugin-og-image

When someone posts a link to your docs in Slack, Discord, X or LinkedIn, this [TypeDoc](https://typedoc.org/) plugin gives it a picture: the name of the class or function, what it is, and the first paragraph of its comment.

[![The card of a class called Circle, with its description](https://alexadams6ix.github.io/typedoc-plugin-og-image/assets/share/classes/index.Circle.png)](https://alexadams6ix.github.io/typedoc-plugin-og-image/)

Every page gets its own card. They are drawn while TypeDoc writes your docs, on your own machine: no service, no account, no browser. The [example docs](https://alexadams6ix.github.io/typedoc-plugin-og-image/) show more of them.

## Use it

```sh
npm install --save-dev typedoc-plugin-og-image
```

Then in `typedoc.json`:

```json
{
  "plugin": ["typedoc-plugin-og-image"],
  "hostedBaseUrl": "https://example.com/docs/"
}
```

`hostedBaseUrl` is a setting of TypeDoc itself: the address your docs will have. Sites that show a preview need the full address of the picture, so without it no cards are made and TypeDoc prints a hint.

The pictures land in `assets/share/` beside your docs, and each page names its own in its head (`og:image`, with title, description, size and alt text).

## Settings

All of them are optional. They go into `typedoc.json` too, or on the command line.

| Setting | What it does |
| --- | --- |
| `ogImageLogo` | PNG, JPEG or SVG file, shown in the upper left corner |
| `ogImageAccent` | One colour for the line on top and the kind of the entry. Without it each kind has its own, close to TypeDoc's |
| `ogImageBackground` | Colour of the card, `#101014` by default |
| `ogImageText` | Colour of the name. By default light on a dark card and dark on a light one |
| `ogImageFont` | TTF or OTF file for the text |
| `ogImageFontBold` | TTF or OTF file for the name. Without it the name uses `ogImageFont` |

```json
{
  "ogImageLogo": "./media/logo.svg",
  "ogImageBackground": "#fffdf7",
  "ogImageAccent": "#ff6f61"
}
```

The colour of small text is moved towards the text colour until it has a contrast of 4.5 with the card, so it stays readable whatever accent you choose.

## Good to know

- **Other scripts.** The built-in font, Inter, has Latin, Greek and Cyrillic letters. For Chinese, Japanese, Korean, Arabic and others name a font that has them with `ogImageFont`. If letters are missing, their line is left out and TypeDoc tells you which ones.
- **Size and time.** A card is 20 to 25 KB. A thousand pages took 4 seconds longer on a laptop (Apple M3 Pro).
- **Old previews.** Slack, LinkedIn and others keep a preview for a while. LinkedIn's [Post Inspector](https://www.linkedin.com/post-inspector/) and Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) fetch a page anew.
- **Where the words come from.** From the comment of the entry; for the first page, from your readme. Headings, badges, code blocks and tables are skipped. An entry without a comment shows its parameters and type, or the names of its members.

Tested with TypeDoc 0.26, 0.27 and 0.28 on Node 20, 22 and 24, on Linux, Windows and macOS.

## Credits

Made by [Imagera](https://imagera.ai/), a studio for AI pictures and video that runs in the browser. The code was written with AI assistance (Claude Code). Pictures are drawn with [resvg](https://github.com/thx/resvg-js); the font is [Inter](https://rsms.me/inter/) (SIL Open Font License, see `fonts/OFL.txt`).

MIT licence. Something wrong or missing? [Open an issue](https://github.com/alexadams6ix/typedoc-plugin-og-image/issues).
