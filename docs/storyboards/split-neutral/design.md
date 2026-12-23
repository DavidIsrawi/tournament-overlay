# Split Neutral

[Storyboard PNG](storyboard.png) · [All series](../README.md) · [Template](../../../src/overlay/templates/split-neutral/SplitNeutralOverlay.tsx)

## Visual identity

A meteor grazes Earth above the series lettering. Orange streaks run along
the left plate and the blue horizon marks the right. The navy behind each
name stays clear of the illustration.

## On air

Pin the OBS source with `?template=split-neutral`. The meteor crest sits
between the scores. A smaller comet marks the round and phase at the upper left.

## Component details

Center each digit on the bright score face, excluding the lower bevel. The
stem of `1` shifts 2 px left for optical alignment. The event and phase use
Earth blue, and the player details sit in navy tabs with clipped corners.
See the [shared layout and fallbacks](../README.md#shared-layout-and-behavior).

## Motion

| Frame | Left player scores |
| --- | --- |
| Before | The score is 1:1. |
| 80 ms | A spark travels from the crest toward the left score. The old digit is still visible. |
| 160 ms | The spark hits, the digit changes to 2 and the flare begins. |
| 420 ms | The flare clears. The score holds at 2:1. |

The right score mirrors the same path. Names stay still during a score change.

**New set:** Both player plates slide 16 px inward over 220 ms. The crest stays fixed.

**Reduced motion:** Show the new score or set immediately without the spark,
flare or plate movement.

## Color palette

| Role | sRGB hex |
| --- | --- |
| Outline | `#0B112B` |
| Nameplate | `#182445` |
| Light type | `#FFFAE9` |
| Left score | `#FFAF4A` |
| Right score | `#71DBFF` |
| Meteor | `#FF9740` |
| Earth | `#60CEFF` |
| Left bevel | `#ED581D` |
| Right bevel | `#2879C6` |

## Typography

| Element | Preferred family | Size | Weight |
| --- | --- | --- | --- |
| Player names | Avenir Next | 23 to 31 px | 900 |
| Scores | Arial Black | 44 px maximum | 900 |
| Round | Avenir Next | 18 px | 900 |
| Phase | Avenir Next | 17 px | 900 |
| Tournament / event | Avenir Next | 18 / 17 px | 900 |
| Sponsor / player details | Avenir Next | 15 / 17 px | 900 / 850 |

[Styles and animation timings](../../../src/overlay/templates/split-neutral/styles.css) · [Crest](../../../src/overlay/templates/split-neutral/crest.svg)
