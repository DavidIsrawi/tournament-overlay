# SmashBowl

[Storyboard PNG](storyboard.png) · [All series](../README.md) · [Template](../../../src/overlay/templates/smashbowl/SmashBowlOverlay.tsx)

## Visual identity

The blue bowling ball carries the stacked Smash Bowl lettering. A cherry-red
arrow wraps around the ball, echoing a bowling alley marquee.

## On air

Pin the OBS source with `?template=smashbowl`. Cream lane signs point toward
purple and teal score panels. A pair of pins and a row of bulbs mark the round
plate at the upper left.

## Component details

The three lamps sit on the inner edge of each score panel, next to the ball.
Wider scores shrink to clear the lamps. The lower-left event plate has a gold
stripe. Player details appear on cream tabs beneath the names.
See the [shared layout and fallbacks](../README.md#shared-layout-and-behavior).

## Motion

| Frame | Left player scores |
| --- | --- |
| Before | The score is 1:1. The three lamps are dim. |
| 0 ms | The left score changes to 2 immediately. The border and bottom lamp light up. |
| 100 ms | The top lamp lights after the middle lamp at 50 ms. A star appears beside the score. |
| 320 ms | The border and lamps return to their resting state. The score holds at 2:1. |

Each lamp lights for 220 ms. The two sides can animate independently.

**New set:** The 13 bulbs in the round arrow light from left to right.
Each starts 13 ms after the previous one and glows for 84 ms, for a total of
240 ms. Names appear immediately.

**Reduced motion:** Scores and names update immediately. The lamps, border
and star stay at rest.

## Color palette

| Role | sRGB hex |
| --- | --- |
| Outline | `#191E35` |
| Nameplate | `#FFF3D7` |
| Light type | `#FFFDF0` |
| Left score | `#65398A` |
| Right score | `#006967` |
| Arrow | `#E8484F` |
| Ball | `#505AC0` |
| Bulbs | `#FFBC4B` |
| Lane bevel | `#E8CD96` |

## Typography

| Element | Preferred family | Size | Weight |
| --- | --- | --- | --- |
| Player names | Avenir Next | 23 to 31 px | 900 |
| Scores | Avenir Next Condensed | 45 px maximum | 900 |
| Round | Avenir Next Condensed | 20 px | 700 |
| Phase | Avenir Next | 17 px | 900 |
| Tournament / event | Avenir Next Condensed | 18 / 17 px | 900 |
| Sponsor / player details | Avenir Next | 15 / 17 px | 900 / 850 |

[Styles and animation timings](../../../src/overlay/templates/smashbowl/styles.css) · [Badge](../../../src/overlay/templates/smashbowl/smashbowl-badge.svg)
