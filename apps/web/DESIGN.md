---
name: Seedrush
description: A 2003 web game portal, cleaned up. Sky-blue ground, Luna-blue window title bars, bevelled silver controls, one orange accent, red LCD counters.
colors:
  sky: "#cfe3f7"
  sky-deep: "#9fc4ea"
  blue: "#1f5fbf"
  blue-dark: "#123f87"
  blue-light: "#4a8ee8"
  link: "#0b4fb3"
  silver: "#e3e7ed"
  silver-mid: "#cdd4dd"
  silver-dark: "#8994a3"
  border: "#6c7a8c"
  bevel-shade: "#8a96a6"
  input-border: "#7f9db9"
  white: "#ffffff"
  field-white: "#f4f7fb"
  zebra: "#f5f8fc"
  ink: "#18212d"
  ink-soft: "#3c4858"
  orange: "#f39a1e"
  orange-ink: "#a84c00"
  orange-text: "#2a1500"
  info: "#ffffe1"
  info-border: "#c8c38f"
  highlight: "#fff3a3"
  lcd-bg: "#120202"
  lcd-on: "#ff2b1c"
  lcd-off: "#3b0c08"
  gold: "#e0b100"
  silver-medal: "#a9b3bf"
  bronze: "#b8743a"
  error-ink: "#9e1c13"
  error-bg: "#fdecea"
  block-i: "#4aa3e8"
  block-j: "#24498c"
  block-l: "#f6c27a"
  block-o: "#f39a1e"
  block-s: "#a3aebb"
  block-t: "#2f6fd0"
  block-z: "#5d6f86"
typography:
  display:
    fontFamily: "\"Press Start 2P\", \"Courier New\", monospace"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "0"
  wordmark:
    fontFamily: "\"Press Start 2P\", \"Courier New\", monospace"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0"
  score-large:
    fontFamily: "\"Press Start 2P\", \"Courier New\", monospace"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "0"
  game-title:
    fontFamily: "\"Press Start 2P\", \"Courier New\", monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
  score:
    fontFamily: "\"Press Start 2P\", \"Courier New\", monospace"
    fontSize: "10px"
    fontWeight: 400
    letterSpacing: "0"
  headline:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  title:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "12px"
    fontWeight: 700
  body:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  body-sm:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  label:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "11px"
    fontWeight: 700
  caption:
    fontFamily: "Tahoma, Verdana, \"Segoe UI\", Geneva, sans-serif"
    fontSize: "11px"
    fontWeight: 400
  mono:
    fontFamily: "\"Lucida Console\", \"Courier New\", monospace"
    fontSize: "11px"
    fontWeight: 400
rounded:
  none: "0"
  control: "3px"
  title-inner: "4px 4px 0 0"
  window-top: "5px 5px 0 0"
spacing:
  "2": "2px"
  "4": "4px"
  "6": "6px"
  "8": "8px"
  "10": "10px"
  "12": "12px"
  "16": "16px"
  "28": "28px"
components:
  button:
    backgroundColor: "{colors.silver}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "3px 14px"
    height: "25px"
  button-active:
    backgroundColor: "{colors.silver-mid}"
    textColor: "{colors.ink}"
    padding: "4px 13px 2px 15px"
  button-disabled:
    backgroundColor: "{colors.silver}"
    textColor: "{colors.ink-soft}"
  button-primary:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.orange-text}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "3px 14px"
    height: "25px"
  button-primary-big:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.orange-text}"
    rounded: "{rounded.control}"
    padding: "6px 22px"
    height: "36px"
  button-icon:
    backgroundColor: "{colors.silver}"
    rounded: "{rounded.control}"
    padding: "0"
    width: "27px"
    height: "25px"
  window:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.window-top}"
    padding: "12px"
  window-title:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.white}"
    typography: "{typography.title}"
    rounded: "{rounded.title-inner}"
    padding: "3px 4px 3px 6px"
    height: "24px"
  window-statusbar:
    backgroundColor: "{colors.silver}"
    textColor: "{colors.ink-soft}"
    typography: "{typography.caption}"
    padding: "3px 8px"
  title-close:
    backgroundColor: "#c63b1f"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    width: "21px"
    height: "21px"
  tab:
    backgroundColor: "{colors.silver-mid}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.window-top}"
    padding: "6px 16px 5px"
  tab-current:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ink}"
    padding: "6px 16px 7px"
  menubar-item-hover:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.white}"
    padding: "3px 8px"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "3px 6px"
    height: "24px"
  lcd:
    backgroundColor: "{colors.lcd-bg}"
    textColor: "{colors.lcd-on}"
    rounded: "{rounded.none}"
    padding: "3px"
    height: "26px"
  sunken-panel:
    backgroundColor: "{colors.silver}"
    rounded: "{rounded.none}"
    padding: "8px 10px"
  table-header:
    backgroundColor: "{colors.silver-mid}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    padding: "4px 8px"
  table-row:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: "5px 8px"
  table-row-even:
    backgroundColor: "{colors.zebra}"
  table-row-me:
    backgroundColor: "{colors.highlight}"
  medal-gold:
    backgroundColor: "{colors.gold}"
    size: "10px"
  medal-silver:
    backgroundColor: "{colors.silver-medal}"
    size: "10px"
  medal-bronze:
    backgroundColor: "{colors.bronze}"
    size: "10px"
  keycap:
    backgroundColor: "{colors.silver}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "1px 5px"
    width: "22px"
  testnet-strip:
    backgroundColor: "{colors.info}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: "4px 0"
  badge:
    backgroundColor: "{colors.white}"
    textColor: "{colors.orange-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "1px 6px"
  verdict-ok:
    backgroundColor: "#eaf2fd"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    padding: "4px 6px"
  verdict-bad:
    backgroundColor: "{colors.error-bg}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    padding: "4px 6px"
  dialog:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.window-top}"
    padding: "10px"
    width: "220px"
---

# Design System: Seedrush

## Overview

**Creative North Star: "The Front Page of a 2003 Game Portal"**

Seedrush is an MSN Games / Yahoo! Games front page from 2003, played straight and cleaned up. The page ground is a pale sky blue. Every piece of content sits in its own small app window: a Luna-blue title bar with a 16px pixel icon and a white Tahoma bold title, a 1px dark-blue frame, and a white body. Controls are chunky silver bevels that visibly press in. The game itself opens as one centred game window with a menu bar, sunken wells and red seven-segment counters, like Minesweeper.

The density is that of a desktop application, not a marketing page. Body text is 13px Tahoma, tables and buttons are 12px, and labels are 11px. Windows sit 16px apart on a 1040px page with a 300px sidebar. Depth is entirely 2D: light top-left edges, dark bottom-right edges, and sunken wells drawn with two-tone 1px borders. Nothing glows, nothing floats, and nothing is three-dimensional.

The system is explicitly not a 2020s crypto dashboard: no dark gradients, no neon, no glass, no hero metrics. Motion is limited to instant XP-style state changes (hover highlight, pressed bevel). Nothing animates during a run.

**Key Characteristics:**
- Sky-blue page, white window bodies, silver-grey chrome; orange is the only accent.
- Every content block is a window: blue title bar, 16px pixel icon, 1px dark-blue frame, square bottom corners.
- Bevelled 1px controls that invert when pressed; elevation is drawn by borders, never by drop shadows.
- Press Start 2P only for game titles, scores and the portal wordmark; Tahoma/Verdana for everything else.
- Red seven-segment LCD counters in sunken black wells; gold/silver/bronze medal squares in leaderboards.
- Authored pixel art (32x32 game icons, 16px title icons) rendered with crisp edges.

## Colors

A cool, low-saturation Windows XP palette (sky blue, Luna blue, silver-grey, white) with a single warm orange accent and two tightly fenced special-purpose colours: LCD red and medal metals.

### Primary
- **Luna Blue** (`blue`): window title bars (gradient from Luna Light through Luna Blue), the tab strip, the active menubar item, text selection, the check mark and the input focus outline.
- **Luna Deep Navy** (`blue-dark`): every window and dialog frame, the header's bottom rule, tab borders, title-text emboss, game names in pixel type and prose sub-headings.
- **Luna Light** (`blue-light`): the bright top of the title-bar and tab-strip gradients.
- **Portal Link Blue** (`link`): text links; they hover to Luna Deep Navy.

### Secondary
- **Pale Sky** (`sky`): the page ground, the current tab (which merges into the page), and the featured-art well.
- **Deep Sky** (`sky-deep`): the top of the page-ground gradient (fading into Pale Sky over 220px) and the footer rule.

### Tertiary
- **Arcade Orange** (`orange`): the only accent. Primary button fills (gradient from #ffd98c through Arcade Orange to #e2830a) and orange blocks in the game. Primary buttons carry dark brown text (`orange-text`) on top.
- **Burnt Orange Ink** (`orange-ink`): orange used as text, where plain orange would fail contrast: the final score in the result dialog, the TESTNET badge, and prize/best-score amounts (the `.money` style).

### Neutral
- **Window White** (`white`): window bodies, inputs, the header band, bevel highlights.
- **Field White** (`field-white`): the playfield and preview canvases, and the top of the tab gradient.
- **Zebra Blue-White** (`zebra`): even table rows.
- **Chrome Silver** (`silver`): window status bars, menubars, toolbars, sunken panels, the game window body, disabled buttons.
- **Chrome Silver Mid** (`silver-mid`): internal dividers, the bottom of the table-header gradient, the pressed-button fill.
- **Chrome Silver Dark** (`silver-dark`): scrollbar thumb.
- **Bevel Slate** (`border`): button, keycap and table-header borders.
- **Bevel Shade** (`bevel-shade`): the dark top-left edge of sunken wells.
- **Field Frame Blue** (`input-border`): the 1px text-input frame (the XP text-box colour).
- **Ink** (`ink`) and **Soft Ink** (`ink-soft`): body text and secondary text (statuses, captions, labels, footer).
- **Tooltip Cream** (`info`, framed by `info-border`): the testnet strip and touch-device note, the XP tooltip/infobar colour.
- **Highlight Yellow** (`highlight`): the player's own leaderboard row and the "points behind" gap bar.

### LCD, Medals and Blocks
- **LCD Black** (`lcd-bg`), **LCD Red** (`lcd-on`) and **LCD Ember** (`lcd-off`): seven-segment counters only. Unlit segments stay visible in Ember, the way a real LCD shows them.
- **Medal Gold**, **Medal Silver** and **Medal Bronze** (`gold`, `silver-medal`, `bronze`): the 10px rank squares for places 1 to 3, and nothing else.
- **Block palette** (`block-i` to `block-z`): the seven Blockfall piece colours, all drawn from the system hues (sky, navy, Luna, orange, light orange, silver, slate). Each has a light-edge and dark-edge partner, defined alongside it in the sidecar.

### Named Rules
**The One Accent Rule.** Orange is the only accent. It belongs to primary buttons, prize amounts and best-score amounts. One orange Play button per window; everything else is silver.

**The LCD Red Rule.** Red as a display colour lives only in the LCD counters. It is never used for emphasis, decoration, headings or prices. The only other reds are status signals: the Luna close button on the game window's title bar (native XP chrome), and error state (`error-ink` field errors, the `error-bg` failed-replay and failed self-test panels, the red error cross, and the slash on the muted speaker).

**The Medal Metal Rule.** Gold, silver and bronze appear only as medal squares beside ranks 1 to 3. Never use gold for trophies, badges or highlights; the trophy icon is drawn in orange.

## Typography

**Display Font:** Press Start 2P (with Courier New, monospace), loaded via `@fontsource/press-start-2p` at weight 400.
**Body Font:** Tahoma (with Verdana, Segoe UI, Geneva, sans-serif).
**Label/Mono Font:** Lucida Console (with Courier New) for seeds and hashes.

**Character:** A chunky 8-bit arcade face for the game names and numbers, set against the plain, dense Tahoma of a 2003 desktop. The pixel face is the game talking; Tahoma is the portal talking.

### Hierarchy
- **Display** (Press Start 2P 400, 20px, line-height 1.2): the featured game name in the lobby, in Luna Deep Navy.
- **Wordmark** (Press Start 2P 400, 18px, line-height 1; 13px under 600px): the "Seedrush" portal title in Luna Blue, next to the 32px trophy.
- **Score Large** (Press Start 2P 400, 18px, line-height 1.3): the final score in the result dialog, in Burnt Orange Ink.
- **Game Title** (Press Start 2P 400, 11px, line-height 1.4): game names on the game tiles.
- **Score** (Press Start 2P 400, 10px): score cells in leaderboard tables, right-aligned.
- **Headline** (Tahoma bold, 14px): prose sub-headings on the Fair play page, in Luna Deep Navy.
- **Title** (Tahoma bold, 12px): window titles (white on blue), buttons, tabs and table headers.
- **Body** (Tahoma 400, 13px, line-height 1.45): running text. Prose caps at 68ch; the featured pitch caps at 52ch.
- **Body Small** (Tahoma 400, 12px): tables, meta lists, menubar items, dialog text, the testnet strip.
- **Label** (Tahoma bold, 11px, uppercase): LCD captions ("Score", "Time", "Your best today"), Hold/Next labels, the TESTNET badge, keycaps.
- **Caption** (Tahoma 400, 11px): status bars, footer, game-tile status, the replay verdict.
- **Mono** (Lucida Console 400, 11px): seeds and state hashes.

### Named Rules
**The Pixel Font Rule.** Press Start 2P is reserved for game titles, scores and the portal wordmark. Never use it for buttons, window titles, labels, body text or navigation. It is always weight 400 with zero letter-spacing.

**The Tabular Score Rule.** Score columns are right-aligned with tabular numerals, so the digits line up from row to row.

## Layout

The page is a single centred column, `min(1040px, 100% - 24px)`, which leaves a 12px gutter on each side on small screens. From top to bottom the shell is: the cream testnet strip, the white header band (wordmark left; wallet slot and mute button right), the blue tab strip, then `main` with 16px top and 28px bottom padding, then the footer.

The lobby is a two-column grid: a flexible main column and a 300px sidebar, with a 16px gap between columns and between stacked windows. Game tiles run three across. The featured window uses a 112px art well, a flexible text column and an auto-width LCD column. The game screen is a three-column grid with the game window centred in the middle track and the Controls window to its right (at most 280px wide).

Spacing works on a small desktop rhythm of 4, 8, 12 and 16px, with 2, 3, 6 and 10px used for tight chrome (button padding, title-bar padding, game-window body). Window bodies are padded 12px; status bars 3px by 8px.

Responsive behaviour:
- **Under 1000px:** the game and Controls windows stack and centre; Controls grows to 460px.
- **Under 900px:** the lobby becomes one column and the game tiles stack.
- **Under 620px:** the featured window stacks its art, text and LCD.
- **Under 600px:** the wordmark drops to 13px, and the subtitle and wallet status text hide.
- **Under 480px:** the game body and HUD tighten to 6px, dialogs narrow to 172px, and optional table columns hide.

## Elevation & Depth

The system is flat 2D, and depth is drawn with 1px borders rather than shadows. A raised control has a light top-left inner edge and a dark bottom-right inner edge. A sunken well (the LCD, HUD, playfield, Hold/Next previews, featured art) reverses it: a dark top-left border (`bevel-shade`) and a white bottom-right border. Windows are not lifted off the page at all; their 1px Luna Deep Navy frame is the whole elevation statement. There are no drop shadows, no blurred shadows and no glows anywhere.

The only box-shadows in the build are 1px bevel edges drawn inside controls, plus the button hover rim, a hard 1px outer ring with no blur. Window title text carries a 1px Luna Deep Navy emboss (`text-shadow: 1px 1px 0`), exactly as on XP title bars, and only there.

### Named Rules
**The Border-Is-Elevation Rule.** Raised and sunken are declared by two-tone 1px borders. If a surface needs to look lifted, give it a bevel; never a drop shadow.

**The Press-In Rule.** Pressing a button inverts its bevel (dark edge top-left, light edge bottom-right), darkens its fill and nudges its label 1px down and right. The change is instant, with no transition.

## Shapes

The form language is rectilinear. Rounding appears in only three places, all borrowed from XP: windows, dialogs and tabs round their **top** corners only (5px, with 4px on the title bar inside) and keep square bottom corners. Buttons, keycaps and the title-bar close button use a small 3px radius. Everything else is square: inputs, LCD wells, sunken panels, tables, badges and medal squares.

All borders are 1px. The only exception is keycaps, which have a 2px bottom border to read as a physical key. Pixel art is rendered at integer scales with `image-rendering: pixelated` and `shape-rendering: crispEdges`. Game blocks are square cells with a light edge on the top and left and a dark edge on the bottom and right (edge thickness `max(2px, cell / 8)`), plus a 1px ink outline at 55% opacity.

## Components

### Buttons
Chunky, physical and silver: they look like they press.
- **Shape:** gently rounded corners (3px), 1px Bevel Slate border, minimum height 25px, padding 3px by 14px, Tahoma bold 12px.
- **Default:** a white-to-silver vertical gradient with a white inner highlight top-left and a #b3bcc7 inner shade bottom-right.
- **Primary:** an orange gradient (#ffd98c, Arcade Orange, #e2830a) with a #9a5200 border and dark brown text. One per window, for the main action (Play, Start, Save score, Play again).
- **Big:** minimum height 36px, padding 6px by 22px, 14px text. Used for the featured Play and the Ready dialog's Start.
- **Hover:** the border turns amber (#d88a1b) and a 1px #ffd48a outer rim appears, the XP "hot" button. Primary hover brightens the gradient.
- **Active:** the bevel inverts and the label shifts 1px (see the Press-In Rule).
- **Focus:** a 1px dotted ink rectangle inset 4px inside the button.
- **Disabled:** flat Chrome Silver, #aab3be border, #6b7684 text, `not-allowed` cursor.
- **Icon:** a 27px by 25px square holding a 16px pixel icon (the mute button).

### Windows (Cards / Containers)
The core unit of the portal: every content block is one.
- **Corner Style:** top corners rounded 5px, bottom corners square.
- **Background:** a Window White body; status bars, menubars and toolbars in Chrome Silver.
- **Border:** 1px Luna Deep Navy.
- **Title bar:** minimum height 24px, a Luna gradient (Luna Light, then Luna Blue at 55%, then #1a54ae), a 16px pixel icon, then a white Tahoma bold 12px title that truncates with an ellipsis. Title controls (mute, close) sit on the right.
- **Internal Padding:** 12px body (or flush for tables); status bar 3px by 8px in 11px Soft Ink above a 1px Chrome Silver Mid rule.
- **Dialog:** the same window recipe at 220px (232px for the result dialog), centred over the playfield.

### Inputs / Fields
- **Style:** square, 1px Field Frame Blue border, white fill, 13px Tahoma, minimum height 24px, padding 3px by 6px.
- **Focus:** a solid 1px Luna Blue outline flush against the field. Text fields are the one control without a dotted rectangle, as on XP.
- **Error:** an 11px `error-ink` message below the field.

### Navigation
- **Portal tabs:** sit on the blue tab strip. Each tab is Tahoma bold 12px with a 1px Luna Deep Navy border and no bottom border, top corners rounded 5px, and a pale silver gradient. The current tab turns Pale Sky, drops 1px and grows 2px taller, so it merges into the page below. Hover lightens the gradient.
- **Menubar** (game window): flat 12px items in Chrome Silver. On hover or when open, an item turns Luna Blue with white text and a Luna Deep Navy border.
- **Toolbar tabs** (leaderboard views): default buttons; the selected one is held in the pressed state.
- **Mobile:** tabs keep their shape and their horizontal padding drops to 10px.

### LCD Counter (signature)
Red seven-segment numerals in a sunken black well, like the Minesweeper counters. Each digit is an SVG with a 12:21 aspect ratio (26px tall by default), with lit segments in LCD Red and unlit segments in LCD Ember. Values are zero-padded to a fixed digit count (7 for scores, 3 for seconds). The well is LCD Black with 3px padding, a 2px gap between digits, and the sunken two-tone 1px border. An 11px bold uppercase Soft Ink label sits above it. Used for the in-game Score and Time and the lobby's "Your best today".

### Leaderboard Table
Classic and dense. Header cells use a white-to-silver gradient in Tahoma bold 12px above a 1px Bevel Slate rule. Rows are 12px with 5px by 8px padding, a 1px Chrome Silver divider, and Zebra Blue-White on even rows. Each rank has a 10px medal square (gold, silver or bronze with a 1px 45%-black border) for places 1 to 3. The player's own row is Highlight Yellow. Scores are in the pixel face, right-aligned with tabular numerals.

### Keycaps
Inline key labels in the Controls window: Tahoma bold 11px, minimum width 22px, a 1px Bevel Slate border with a 2px bottom edge, 3px radius, and a white-to-silver gradient.

### Testnet Strip and Badge
A full-width Tooltip Cream bar (12px text, #c8c38f bottom border) above the header on every page, led by a square TESTNET badge (white fill, 1px Burnt Orange Ink border and text, 11px bold uppercase).

### Replay Verdict
A compact 1px-framed note in the result dialog: a blue-tinted panel (#eaf2fd, #7fa6dc frame) with a blue pixel check when the replay verifies, and an `error-bg` panel (#d08a83 frame) with the red cross when it fails.

### Pixel Art
Authored row-by-row as character grids and rendered as crisp SVG rectangles. Game icons are 32px (shown at 64px when featured, scaled to the 112px well); title-bar icons are 16px. Icons use only system colours: block hues, Luna navy, white and orange.

## Do's and Don'ts

### Do:
- **Do** put every content block in a window: a blue title bar with a 16px pixel icon and a white Tahoma bold 12px title, a 1px Luna Deep Navy frame, a white body padded 12px, top corners rounded 5px and bottom corners square.
- **Do** declare depth with two-tone 1px borders: raised controls are light top-left and dark bottom-right; sunken wells are the reverse.
- **Do** use Arcade Orange only for the primary button, prize amounts and best scores, and use Burnt Orange Ink whenever orange is text.
- **Do** show focus as a 1px dotted rectangle: ink on silver and white surfaces, white on blue surfaces (tabs, title bars). Text inputs use a solid 1px Luna Blue outline.
- **Do** set game titles and scores in Press Start 2P at weight 400, and everything else in Tahoma/Verdana at 11 to 14px.
- **Do** show counters as red seven-segment LCDs in a sunken black well, zero-padded to a fixed width.
- **Do** keep state changes instant: hover, pressed and current states switch with no transitions, and nothing moves during a run.

### Don't:
- **Don't** use drop shadows, blurred shadows or glows to lift anything. The only box-shadows are 1px bevel edges and the 1px button hover rim.
- **Don't** use dark gradients, neon, glass, 3D or perspective. Gradients are light, vertical bevel fills only (buttons, tabs, title bars, table headers, the page ground).
- **Don't** introduce a second accent colour or put red outside the LCD counters, apart from the native close button and error states.
- **Don't** use gold, silver or bronze anywhere but the rank medal squares.
- **Don't** set buttons, window titles, labels or body text in Press Start 2P.
- **Don't** round bottom corners of windows, or round inputs, LCD wells, tables or medal squares.
- **Don't** use borders thicker than 1px, except the 2px bottom edge of keycaps.
