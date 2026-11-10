---
name: Tournament Overlay
description: A nautical chart-room operator console paired with a tactile Octagon broadcast overlay.
colors:
  deep-navy: "#202942"
  raised-navy: "#2c3856"
  canvas: "#e8e5dd"
  paper: "#f8f5ec"
  sand: "#f1d3a0"
  brass: "#d99b33"
  octagon-purple: "#68458f"
  harbor-teal: "#185f64"
  muted-ink: "#5b6171"
  rule: "#c8c3b6"
  healthy: "#2c775a"
  warning: "#a76a1b"
  danger: "#a23b42"
typography:
  display:
    fontFamily: "Avenir Next, Avenir, Trebuchet MS, Segoe UI, sans-serif"
    fontSize: "clamp(25px, 2vw, 42px)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Avenir Next, Avenir, Trebuchet MS, Segoe UI, sans-serif"
    fontSize: "23px"
    fontWeight: 800
    lineHeight: 1.1
  body:
    fontFamily: "Avenir Next, Avenir, Trebuchet MS, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "Avenir Next, Avenir, Trebuchet MS, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.08em"
rounded:
  small: "4px"
  control: "7px 15px"
  panel: "8px 24px"
  score: "10px 28px"
  circle: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.octagon-purple}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "42px"
  button-load:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.deep-navy}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "42px"
  input:
    backgroundColor: "#fffdf7"
    textColor: "{colors.deep-navy}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "42px"
  panel-dark:
    backgroundColor: "{colors.raised-navy}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: "24px 22px"
---

# Design System: Tournament Overlay

## Overview

**Creative North Star: "The Tournament Chart Room"**

Tournament Overlay combines a practical event operations desk with the tactile, slightly whimsical nautical identity of the Octagon broadcast package. The dashboard is paper-forward and dense enough to scan bracket flow quickly; its command bar and scene rail use deep navy to signal durable controls and current broadcast state. The overlay amplifies the same sand, brass, purple, teal, helm, and tentacle vocabulary into a clean transparent broadcast silhouette.

Decoration must carry identity or structure. Fine paper flecks, diagonal rail texture, asymmetric corners, and dimensional control shadows are deliberate material cues, not generic background effects.

**Key Characteristics:**

- Warm paper and canvas work surfaces framed by deep navy command areas
- Purple and teal as stable port/starboard identities
- Brass and sand for emphasis, loading, and tournament ornament
- Asymmetric rounded corners that suggest fitted plates rather than generic cards
- Strong player names with compact uppercase labels and telemetry
- Motion only when a set or score changes

## Colors

The palette feels like a night-blue chart case opened over warm event paperwork, with purple and teal preserved from the Octagon identity.

### Primary

- **Deep Navy** (`#202942`): command bar, round headers, score outlines, and primary ink.
- **Octagon Purple** (`#68458f`): primary buttons, port-side scores, selected states, and signature linework.

### Secondary

- **Harbor Teal** (`#185f64`): starboard-side scores and completed-set state.
- **Chart Sand** (`#f1d3a0`): event loading actions, player plates, chips, and broadcast surfaces.
- **Brass Marker** (`#d99b33`; overlay variant `#e3ad4f`): key rules, helm trim, and restrained highlights.

### Neutral

- **Canvas** (`#e8e5dd`): dashboard page background.
- **Paper** (`#f8f5ec`): bracket cards and light surfaces.
- **Raised Navy** (`#2c3856`): scene rail and darker secondary surface.
- **Muted Ink** (`#5b6171`): secondary copy and labels.
- **Rule** (`#c8c3b6`): dividers and quiet borders.

### Status

- **Healthy** (`#2c775a`), **Warning** (`#a76a1b`), and **Danger** (`#a23b42`) always pair with explicit text.

**The Side Identity Rule.** Purple is port/player one; teal is starboard/player two. Do not swap those meanings to decorate unrelated state.

## Typography

**Display Font:** Avenir Next with Avenir, Trebuchet MS, and Segoe UI fallbacks
**Body Font:** Avenir Next with the same system-safe fallbacks
**Label/Mono Font:** Avenir Next for labels; UI monospace only for the literal OBS URL

**Character:** One humanist sans family keeps the operator console compact and familiar. Heavy weights and controlled uppercase labels give the overlay its broadcast force without sacrificing dashboard readability.

### Hierarchy

- **Display** (900, fluid `25-42px`, `1`): player names, boot title, and major event headings.
- **Title** (800, `23px`, `1.1`): scene and workspace headings.
- **Body** (500, `15px`, `1.4`): controls, bracket detail, and explanatory copy.
- **Label** (900, `10-11px`, `0.07-0.09em`, uppercase): phase, round, connection, and set status.

**The Player Name Rule.** Player names receive the strongest type weight. Sponsor
prefixes shrink or disappear before names are shortened. Octagon shows at most
two selected metadata fields; missing or oversized details are omitted whole,
not clipped. Common round names use deliberate broadcast abbreviations, with
wrapping for unfamiliar names instead of an ellipsis.

## Layout

The dashboard begins with a compact application header and collapsible event
setup, followed by a sticky full-width broadcast desk. Live output and the next
set sit side by side, above the phase strip and full-width bracket. Rounds stack
vertically in chronological order with clear navy headers; sets wrap into a dense
responsive grid so wheel, trackpad, keyboard, and touch follow the natural page
axis. A disclosure beneath the desk contains immediate live actions, design and
metadata settings, and OBS setup.

Below 1080px the desk's buttons move below their player names, not below the
bracket. Live and next-set context stays side by side on narrow screens, with
wrapping player names and persistent Take live and Hide/Show controls. Below
720px the header wraps and each round's set grid becomes one column. Expanded
setup controls scroll within a bounded area so primary controls remain available.
On viewports at most 600px tall, the whole broadcast desk becomes one
viewport-bounded scroll area instead. This keeps the last setup controls
reachable without trapping them beneath an independently scrolling panel.

Auto-live next set is a disabled-by-default saved option in Settings / Broadcast.
An observed live-set completion starts a 10-second countdown for the selected
eligible next set; its status and Cancel auto-live action remain visible in
Next set, outside the collapsed settings. Manual overrides, hidden output,
changed selections, and stale live data cancel it. Failed fetches keep the
current scene on air. A failed settings save reports that the new scene was
not saved.

The overlay owns a transparent 1920x1080 canvas. Player plates, round context,
and the helm stay in the upper broadcast-safe band; the purple tournament/event
plate sits 27px from the bottom-left edges. Tournament and bracket titles sit
on separate lines in a 256px-wide, 64px-high plate. Its 18px tournament text and
17px bracket text match the top-left round plate. The footprint stays left of
the character HUD and away from centered player cameras in the reference
stream layout. Each line truncates independently with an ellipsis. Standard
round titles use WR/LR, Winners/Losers Quarters, Winners/Losers Semis, full
Winners/Losers Finals and Grand Finals labels, and GF Reset. It scales the complete
stage proportionally to the browser source rather than reflowing individual plates.

## Elevation & Depth

The dashboard uses shallow structural shadows: the command bar floats over content, controls depress on activation, and the selected set receives a focused outline. Most grouping comes from tonal surfaces and borders. The overlay is intentionally more dimensional, using beveled borders, inset brass/sand rings, paper texture, and compact drop shadows so it remains legible over gameplay.

### Shadow Vocabulary

- **Command lift** (`0 8px 20px rgba(32, 41, 66, 0.22)`): sticky command bar only.
- **Control press** (`0 3px 0 rgba(32, 41, 66, 0.35)`): actionable buttons at rest; removed on active press.
- **Broadcast plate** (`0 4px 0 rgba(32, 41, 66, 0.45), 0 10px 10px rgba(0, 0, 0, 0.26)`): Octagon player and match plates.

**The Structural Shadow Rule.** Shadows explain stacking, pressability, or broadcast separation; they are not ambient decoration for every panel.

## Shapes

The signature shape is a fitted plate with opposing asymmetric corners: usually `7px 15px`, `7px 17px`, or the more pronounced `10px 30px` overlay plate. Score boxes mirror each other across port and starboard. Circles are reserved for the helm, status dots, and compact numeric badges. Pills are reserved for small status labels.

## Components

### Buttons

- **Shape:** 42px tall, 2px outline, asymmetric `7px 15px` corners, and a small press shadow.
- **Primary:** Octagon Purple with white text.
- **Load:** Chart Sand with Deep Navy text and Brass border.
- **Hover / Focus:** brightness increase on hover; 3px warm-brass focus outline with 2px offset.
- **Secondary:** transparent or white surface with a quiet gray rule.

### Inputs

- **Shape:** 42px tall with asymmetric corners matching buttons.
- **Surface:** warm near-white (`#fffdf7`) with a strong gray-blue border.
- **Label:** compact uppercase text above the field; labels never rely on placeholders.

### Chips

- **Style:** sand broadcast chip with Deep Navy border and asymmetric corners; dashboard status chips may use a true pill because they are telemetry.
- **State:** purple/teal sublabels preserve port/starboard identity.

### Cards / Containers

- **Set cards:** warm paper, subtle fleck material, left state rail, and asymmetric corners. Selected cards add a purple outline; completed cards use teal on the state rail.
- **Broadcast desk:** Raised Navy with a restrained diagonal texture and brass
  bottom edge. Live output comes first, separated from Next set by a quiet rule.
- **Preview and live scene:** Chart Sand **Take live** fetches current data before
  replacing the output. Set-card selection only updates Preview; **On air**,
  **Hidden**, and **Disconnected** labels make output state explicit. Hide/Show
  is a secondary action, while Restore previous remains in **Settings**.
  Settings uses three compact groups: Broadcast, Appearance, and OBS source.
  Broadcast keeps Swap sides, Restore previous, and Auto-live next set together;
  Appearance combines design selection and player details with one
  **Applies live** cue. Instructions stay short and controls remain reachable
  in the bounded settings scroller on narrow or short viewports.
  Bracket and live-set freshness are shown separately on every screen size.
- **Round headers:** Deep Navy bars with compact labels and Chart Sand counts.
- **About and updates:** A secondary command-bar action expands an inline Paper
  section without hiding or interrupting the live controls. It shows installed
  and dashboard versions, an explicit update check, platform-specific download
  links, and safe-upgrade guidance. Failures remain local to this section.

## Do's and Don'ts

### Do:

- **Do** preserve chronological round order in a vertically scannable flow on every screen size.
- **Do** keep connection and freshness state visible, textual, and timestamped.
- **Do** omit oversized optional metadata before player names or scores collide.
- **Do** honor `prefers-reduced-motion` for score, helm, and set transitions.
- **Do** reserve the richer nautical material treatment for set cards, the scene rail, and the overlay.

### Don't:

- **Don't** turn every dashboard region into an equal floating card.
- **Don't** add generic blue gradients; the existing texture vocabulary is paper, paint, brass, and fitted plates.
- **Don't** repurpose purple and teal so side identity becomes ambiguous.
- **Don't** use continuous ambient motion when tournament state is unchanged.
- **Don't** rely on color alone for connection, error, or freshness state.

## Template: CRT Legacy

**Creative North Star: "Line A / Line B, the CRT Legacy set."** A
self-contained overlay world for CRT Legacy events. It shares the stage, data
contract, and readability rules with Octagon and keeps its own palette, type,
and motion. The world is scoped under `.crt-legacy-template`, and none of its
tokens leak into the dashboard or the other templates.

- **Material:** each player is an input line on a flat cobalt monitor chassis
  (`#1828C8`, with a `#3A55E8` top highlight and a `#070F8F` lower edge). The
  name sits in a recessed tube window (`#0A0B1E` glass with static scanlines,
  vignette, and glare). The chassis lip carries an engraved `LINE A` / `LINE B`
  label, a square input LED, and a seven-bar SMPTE strip.
- **Side identity:** magenta (`#D41FBA`; text `#FF3FD8`) is Line A, the left
  player. Cyan (`#1AD5D6`; text `#4FF2F2`) is Line B, the right player. The
  labels belong to plate positions, so Swap sides never mislabels a player.
  Neither color is used for status.
- **Signal:** SMPTE bars use exact 75% values and appear only as trim (the lip
  strips, the round readout's vertical strip, the banner's PLUGE tab) and as
  the channel-change test card. They never sit behind text.
- **Type:** Saira Semi Condensed 600/700 for names, labels, round, and event.
  VT323 for OSD scores and the freshness warning. Both are OFL fonts bundled in
  the template (latin and latin-ext subsets), so OBS never needs the network.
  Names use the shared 31→23px fit.
- **Center:** the redrawn vector CRT Legacy mark. Transition layers clip to
  its screen glass, and the artwork itself is never recolored.
- **Motion:** first render powers on (a phosphor line opens each tube, 420ms).
  `set.loaded` is a channel change: a vertical-hold slip under snow, and the
  mark cuts to the SMPTE test card (360ms). `score.changed` is the focal
  input-press: the LED lights, the old digit misconverges away, the new digit
  burns in with phosphor persistence, a sync pulse runs inward along the strip,
  and a tracking line crosses the mark (620ms). Arrivals use decelerating
  easing only. Nothing moves at rest.
- **Reduced motion:** entrances and set changes become 180ms opacity
  crossfades. A score swaps in place, with the LED lighting and a short bloom
  fading. There's no raster, snow, test card, ghost, or pulse.

**The Engraving Rule.** `LINE A` and `LINE B` are fixed chassis labels, not
data. If a stream test shows viewers reading them as bracket labels, delete
the text and keep the LED. Nothing else depends on it.
