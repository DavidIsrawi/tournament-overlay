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

Tournament Overlay combines a practical event operations desk with the tactile, slightly whimsical nautical identity of the Octagon broadcast package. The dashboard is paper-forward and dense enough to scan bracket flow quickly; its header and broadcast desk use navy to signal durable controls and what is on air. The overlay amplifies the same sand, brass, purple, teal, helm, and tentacle vocabulary into a clean transparent broadcast silhouette.

Decoration must carry identity or structure. Fine paper flecks, diagonal desk texture, asymmetric corners, and dimensional control shadows are deliberate material cues, not generic background effects.

**Key Characteristics:**

- Warm paper and canvas work surfaces framed by a deep navy header and raised navy desk
- Purple and teal as stable port/starboard identities
- Brass and sand for emphasis, loading, and tournament ornament
- Asymmetric rounded corners that suggest fitted plates rather than generic cards
- Strong player names with compact uppercase labels and telemetry
- Motion only when a set or score changes

## Colors

The palette feels like a night-blue chart case opened over warm event paperwork, with purple and teal preserved from the Octagon identity.

### Primary

- **Deep Navy** (`#202942`): application header, round headers, score outlines, and primary ink.
- **Octagon Purple** (`#68458f`): primary buttons, port-side scores, selected states, and signature linework.

### Secondary

- **Harbor Teal** (`#185f64`): starboard-side scores and completed-set state.
- **Chart Sand** (`#f1d3a0`): event loading actions, player plates, chips, and broadcast surfaces.
- **Brass Marker** (`#d99b33`; overlay variant `#e3ad4f`): key rules, helm trim, and restrained highlights.

### Neutral

- **Canvas** (`#e8e5dd`): dashboard page background.
- **Paper** (`#f8f5ec`): bracket cards and light surfaces.
- **Raised Navy** (`#2c3856`): broadcast desk and raised secondary surfaces.
- **Muted Ink** (`#5b6171`): secondary copy and labels.
- **Rule** (`#c8c3b6`): dividers and quiet borders.

### Status

- **Healthy** (`#2c775a`), **Warning** (`#a76a1b`), and **Danger** (`#a23b42`) always pair with explicit text.

**The Side Identity Rule.** Octagon and SmashBowl use purple for port/player one
and teal for starboard/player two. Split Neutral uses meteor orange on the left
and Earth blue on the right. Colors stay with the side when players swap.

### Series overlays

All three tournament series share the same scoreboard arrangement, field order,
name fitting, and fallback labels. To cover less of the game, Octagon has
56px player plates instead of 64px, a shorter round plate, and a tighter details
row. The artwork and score motion belong to each series and stay out of the
gameplay area. Both new designs cut directly to the new state with reduced
motion.

- **Split Neutral:** A meteor crosses the Earth crest. Dark navy plates
  (`#182445`) carry cream names (`#FFFAE9`). Orange (`#FF9740`) and blue
  (`#60CEFF`) trails lead to brighter score faces (`#FFAF4A`, `#71DBFF`).
  Center digits on the bright face, excluding the bevel. A spark travels to the
  changed score, hits at 160ms and clears by 420ms. On a new set, the plates
  move 16px inward over 220ms while the crest stays fixed.
- **SmashBowl:** Cream lane signs (`#FFF3D7`) frame a solid blue ball
  (`#505AC0`) with the Smash Bowl lettering. A cherry arrow (`#E8484F`) and
  gold bulbs (`#FFBC4B`) recall the alley marquee. The score changes immediately
  and three lamps light from bottom to top over 320ms. A new set lights the
  round arrow once from left to right over 240ms.

## Typography

**Display Font:** Avenir Next with Avenir, Trebuchet MS, and Segoe UI fallbacks
**Body Font:** Avenir Next with the same system-safe fallbacks
**Label/Mono Font:** Avenir Next for labels; UI monospace only for the literal OBS URL

**Character:** One humanist sans family keeps the operator console compact and familiar. Heavy weights and controlled uppercase labels give the overlay its broadcast force without sacrificing dashboard readability.

### Hierarchy

- **Display** (900, fluid `25-42px`, `1`): player names, boot title, and major event headings.
- **Title** (800, `23px`, `1.1`): panel and workspace headings.
- **Body** (500, `15px`, `1.4`): controls, bracket detail, and explanatory copy.
- **Label** (900, `10-11px`, `0.07-0.09em`, uppercase): phase, round, connection, and set status.

**The Player Name Rule.** Player names receive the strongest type weight. Sponsor
prefixes shrink or disappear before names are shortened. Series overlays show at most
two selected metadata fields; missing or oversized details are omitted whole,
not clipped. Common round names use deliberate broadcast abbreviations, with
wrapping for unfamiliar names instead of an ellipsis.

## Layout

The dashboard begins with a compact application header and collapsible event
setup, followed by a sticky full-width broadcast desk. **On air** and **Preview**
share equal space on either side of **Go live** above the bracket. Each phase
has one named tab. When the active phase has multiple pools, a row of pool
buttons appears beneath the tabs with the selected pool in Octagon Purple. Long
rows scroll sideways and keep the selected pool in view. The bracket heading
and empty states name the selected pool. Completed sets stay hidden until the
**Show completed sets** switch adds them to the pending ones. Rounds stack vertically in chronological order with clear navy
headers; sets wrap into a dense
responsive grid so wheel, trackpad, keyboard, and touch follow the natural page
axis. The toolbar beneath the player rows keeps **Swap sides**, **Refresh data**,
**Auto-live**, and **Settings** visible as operators scroll through sets.

At 720px and below, **Go live** spans both columns beneath both sets.
Player names wrap and scores stay aligned across both sets. The header wraps
and each round's set grid becomes one column. Expanded
setup controls scroll within a bounded area so primary controls remain available.
On viewports at most 600px tall, the whole broadcast desk becomes one
viewport-bounded scroll area instead. This keeps the last setup controls
reachable without trapping them beneath an independently scrolling panel.

The dashboard saves the toolbar's **Auto-live** setting, which defaults to off.
Seeing the on-air set complete starts a 10-second countdown for the selected
eligible next set. If the bracket refresh resolves a missing player, the
countdown starts then. Its status and Cancel auto-live action remain visible
in Preview. Manual overrides, a hidden overlay,
changed selections, and stale on-air scores cancel it. Failed fetches keep the
current set on air. A failed settings save reports that the change was not saved.
Manual and automatic failures look the same in Preview: the reason,
**Dismiss**, and **Retry going live** when the set isn't on air.

The overlay owns a transparent 1920x1080 canvas. Player plates, round context,
and the helm stay in the upper broadcast-safe band; the purple tournament/event
plate sits 27px from the bottom-left edges. Tournament and bracket titles sit
on separate lines in a 256px-wide, 64px-high plate. Its text is 18px for
the tournament and 17px for the bracket. The footprint stays left of
the character HUD and away from centered player cameras in the reference
stream layout. Each line truncates independently with an ellipsis. Standard
round titles use WR/LR, Winners/Losers Quarters, Winners/Losers Semis, full
Winners/Losers Finals and Grand Finals labels, and GF Reset. It scales the complete
stage proportionally to the browser source rather than reflowing individual plates.

## Elevation & Depth

The dashboard uses shallow structural shadows: the sticky broadcast desk floats over content, controls depress on activation, and the selected set receives a focused outline. Most grouping comes from tonal surfaces and borders. The overlay is intentionally more dimensional, using beveled borders, inset brass/sand rings, paper texture, and compact drop shadows so it remains legible over gameplay.

### Shadow Vocabulary

- **Desk lift** (`0 6px 14px rgba(32, 41, 66, 0.18)`): sticky broadcast desk only.
- **Control press** (`0 3px 0 rgba(32, 41, 66, 0.35)`): actionable buttons at rest; removed on active press.
- **Broadcast plate** (`0 4px 0 rgba(32, 41, 66, 0.45), 0 10px 10px rgba(0, 0, 0, 0.26)`): Octagon player and match plates.

**The Structural Shadow Rule.** Shadows explain stacking, pressability, or broadcast separation; they are not ambient decoration for every panel.

## Shapes

The signature shape is a fitted plate with opposing asymmetric corners: usually `7px 15px`, `7px 17px`, or the more pronounced `10px 30px` overlay plate. Overlay score boxes mirror each other across port and starboard; the dashboard's purple and teal score boxes share one shape. Circles are reserved for the helm, status dots, and compact numeric badges. Pills are reserved for small status labels.

## Components

### Buttons

- **Shape:** 42px tall, 2px outline, asymmetric `7px 15px` corners, and a small press shadow.
- **Primary:** Octagon Purple with white text.
- **Load:** Chart Sand with Deep Navy text and Brass border.
- **Hover / Focus:** brightness increase on hover; 3px warm-brass focus outline with 2px offset.
- **Secondary:** transparent or white surface with a quiet gray rule.

### Switches and checkboxes

- **Switch:** turns a setting on or off, such as **Auto-live** or the startup
  update check. Purple when on over light surfaces, Chart Sand when on over navy.
- **Checkbox:** picks items from a list, such as the player details.

### Inputs

- **Shape:** 42px tall with asymmetric corners matching buttons.
- **Surface:** warm near-white (`#fffdf7`) with a strong gray-blue border.
- **Label:** compact uppercase text above the field; labels never rely on placeholders.

### Chips

- **Style:** sand broadcast chip with Deep Navy border and asymmetric corners; dashboard status chips may use a true pill because they are telemetry.
- **State:** purple/teal sublabels preserve port/starboard identity.

### Cards / Containers

- **Set cards:** warm paper, subtle fleck material, left state rail, and asymmetric corners. Selected cards add a purple outline; completed cards use teal on the state rail.
- **Notices:** Loading, stale-data, error, and update messages float in a stack
  at the bottom right, so they never move the broadcast desk or bracket. Errors
  use Danger, loading and available updates use Chart Sand, and everything else
  uses Warning. The loading notice appears only once the selected pool has fully
  loaded; until then, the bracket area says what's loading.
  One problem gets one message, beside the control that failed or as a notice if
  there is no such control, and it ends when the problem ends. Titles say what
  failed; the text says why.
- **Broadcast desk:** Raised Navy with a restrained diagonal texture and brass
  bottom edge. A filled green dot and green label mark the on-air set. Preview
  uses an outlined dot and muted sand (`#d6c8b1`) and teal (`#aebfbe`) plates.
  Both sides use 17px names and 18px scores, with smaller sponsor prefixes.
  Round names (14px) take priority over event names and timestamps (12px).
- **On air and Preview:** Chart Sand **Go live** fetches current data before
  replacing the set on air. Set-card selection only updates Preview; **On air**,
  **Hidden**, and **Disconnected** labels make the overlay's state explicit. **Show overlay**
  appears only when the overlay is hidden. **Settings** groups Appearance and OBS source.
  Appearance combines design selection and player details with one
  **Changes go on air immediately** cue. Instructions stay short and controls remain reachable
  in the bounded settings scroller on narrow or short viewports.
  Bracket and on-air set freshness are shown separately on every screen size.
- **Round headers:** Deep Navy bars with compact labels and Chart Sand counts.
- **About and updates:** A secondary header action expands an inline Paper
  section without hiding or interrupting the live controls. It shows installed
  and dashboard versions, a startup check switch, a manual check, and
  platform-specific downloads and instructions. When a newer release is
  available, the same action shows a quiet sand badge with its version, and a
  notice offers **View** and **Dismiss**. Dismissing the notice or closing
  this section hides it for that version; the badge stays.
  Failures remain local to this section.

## Wording

Use one name for each thing in the dashboard, server messages, and docs. Code
identifiers and protocol commands keep their existing names.

| Meaning | Use | Avoid |
| --- | --- | --- |
| Visible to viewers | **On air** | Live, broadcasting |
| Put a set on air | **Go live** | Take live, broadcast |
| The graphic in OBS | **Overlay** | Output, scene, scoreboard |
| The local app connection | **Server connected / reconnecting** | Server live, live connection |
| A group within a phase | **Pool** | Phase group |
| The data source | **StartGG** | Provider (except as the field label) |

**Auto-live** is a feature name and stays. Use straight apostrophes and a single
ellipsis character (`…`).

## Do's and Don'ts

### Do:

- **Do** preserve chronological round order in a vertically scannable flow on every screen size.
- **Do** keep connection and freshness state visible, textual, and timestamped.
- **Do** omit oversized optional metadata before player names or scores collide.
- **Do** honor `prefers-reduced-motion` for score, helm, and set transitions.
- **Do** reserve the richer nautical material treatment for set cards, the broadcast desk, and the overlay.

### Don't:

- **Don't** turn every dashboard region into an equal floating card.
- **Don't** add generic blue gradients; the existing texture vocabulary is paper, paint, brass, and fitted plates.
- **Don't** repurpose purple and teal so side identity becomes ambiguous.
- **Don't** use continuous ambient motion when tournament state is unchanged.
- **Don't** rely on color alone for connection, error, or freshness state.
