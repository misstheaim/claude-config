# Writing a map's theme

Each map has its own `theme.css` in its map folder. The build puts it at the end of the page's stylesheet, so it can set the tokens below and override any rule. The engine's built-in tokens are only a neutral fallback, so a map always ships its own theme.

## Rules

- **Both themes.** Define every token you use on bare `:root` with the light values. Redefine them under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` and again under `:root[data-theme="dark"] { … }`, with `color-scheme: dark` in both dark blocks. (Do it the other way round for a dark-first look: dark values on `:root`, light values in the two light blocks.) Never give a colour only inside a media or `[data-theme]` block.
- **Contrast.** Body text 4.5:1 on `--bg`, `--surface` and `--sunken` in both themes; `--muted` too. `--on-color` must read on `--warn`, `--s-progress` and `--s-done` fills.
- **Signals stay signals.** `--warn` is the conflict colour (badges, Remove button), so keep it a clear red or red-orange that is not the accent. The six load colours (`--l-auto`, `--l-recall`, `--l-rule`, `--l-skill`, `--l-command`, `--l-manual`) appear as 9px squares and must be told apart at that size. Make them distinct hues, not shades of one.
- **Fonts** come only from Google Fonts. Put the css2 URL in `config.json` as `fonts`, and set `--display`, `--text` and `--mono` here with real fallback stacks.
- **Nothing external** besides that font URL. No `@import`, no `url()` to other hosts, and never `</style>`.
- **Keep it working at 400px wide**, and keep the focus outlines.
- **Not the WibeBlock look.** Don't use warm beige paper (`#f4ede1`) with brown ink, or the Schibsted Grotesk + IBM Plex Sans + JetBrains Mono trio. That look belongs to the owner's WibeBlock map, and each new map should look like its own project.

## Tokens

| Token | Used for |
|---|---|
| `--bg`, `--surface`, `--sunken`, `--lane` | page, cards and panes, wells and window bars, board lanes |
| `--fg`, `--muted` | text, secondary text |
| `--line`, `--line-strong` | borders, stronger borders and hover |
| `--accent` | focus, links, highlighted links on the board |
| `--edge` | link lines on the board |
| `--l-auto` `--l-recall` `--l-rule` `--l-skill` `--l-command` `--l-manual` | load classes: at session start, memory, read when told, picked by Claude, typed command, never on its own |
| `--s-draft` `--s-ready` `--s-progress` `--s-done` | statuses found in doc headers |
| `--warn`, `--on-color` | conflicts, text on coloured fills |
| `--shadow` | windows, tooltips, menus |
| `--radius`, `--pane-radius` | cards and rows, the two panes |
| `--win-radius`, `--win-border`, `--win-bar-bg`, `--win-bar-fg`, `--win-shadow` | the floating windows |
| `--display`, `--text`, `--mono` | headings, body, paths and code |

Main classes, if a recipe needs more than tokens: `.app` (page), `.top` (header), `.pane`, `.pane-bar`, `.lane`, `.lane-h`, `.node` (doc card), `.chip`, `.cluster`, `.ep` (doc in a folder group), `.part` (folder group), `.src` (row in the context pane), `.rule`, `.note` (list item), `.pill` (kind tag), `.cbadge` (red badge), `.win`, `.win-bar`, `.win-title`, `.wbtn`, `.tip` (tooltip), `.md` (rendered doc), `.iw-head` (item window header), `.pp` (one part in an item window).

## Window styles

Start from one of these and adjust it to the palette.

**Floating cards:** soft, rounded and lifted.
```css
:root { --win-radius: 14px; --win-bar-bg: var(--surface); --win-shadow: 0 2px 6px rgb(0 0 0 / .06), 0 24px 60px rgb(0 0 0 / .18); }
.win-bar { border-bottom-color: transparent; }
```

**Classic title bar:** a solid bar in the accent colour.
```css
:root { --win-radius: 6px; --win-bar-bg: var(--accent); --win-bar-fg: var(--on-color); }
.win-bar { padding-block: 6px; }
.win-title b { font-size: 13px; letter-spacing: .01em; }
```

**Terminal:** square, monospaced, with a hard border.
```css
:root { --win-radius: 0; --radius: 2px; --pane-radius: 0; --win-border: var(--fg); --win-shadow: 6px 6px 0 color-mix(in srgb, var(--fg) 25%, transparent); }
.win-bar, .win-title b, .pane-bar h2 { font-family: var(--mono); }
.win-bar { border-bottom: 1px solid var(--fg); }
```

**Glass:** translucent, with the board blurred behind it.
```css
:root { --win-radius: 16px; --win-bar-bg: transparent; }
.win { background: color-mix(in srgb, var(--surface) 78%, transparent); backdrop-filter: blur(14px) saturate(1.2); }
.win-body, .dw-sum, .iw-head { background: transparent; }
```

## Choosing a palette when the owner leaves it to you

Look at the repo first. A Tailwind config, a tokens or theme file, CSS variables, or a logo or brand colour in the README tells you what the project looks like. Build the palette from that, with neutrals tinted towards its main colour. If the repo has nothing, pick a direction from what the project is about (a CLI tool, a game, a data pipeline…) instead of a generic grey and blue. Then check the contrast rules above in both themes.
