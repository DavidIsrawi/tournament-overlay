# Octagon

[Storyboard PNG](storyboard.png) · [All series](../README.md) · [Template](../../../src/overlay/templates/octagon/OctagonOverlay.tsx)

## Visual identity

The Octagon crest sits inside a brass helm. Deep navy frames the sand
nameplates. A purple tentacle curls under the anchor on the round plate.

## On air

Pin the OBS source with `?template=octagon`. The helm sits between the purple
left score and teal right score. Only the wheel rotates; the logo stays upright.

## Component details

The player plates are 56 px tall, and the details sit 6 px below them. The
tentacle ends level with the bottom of the helm. Score digits sit slightly away
from the helm so it doesn't cover them.

The lower-left plate uses sand lettering on purple. The warning uses navy
lettering on amber. Sponsor prefixes and seed labels match the player's side.
See the [shared layout and fallbacks](../README.md#shared-layout-and-behavior).

## Motion

| Frame | Left player scores |
| --- | --- |
| Before | The score is 1:1. The helm is still. |
| 70 ms | The score box contracts to about 92%. The incoming digit starts to rise as the old one lifts away. |
| 231 ms | The box reaches 116% of its normal size. A brass ring expands around it. |
| 620 ms | The score is 2:1. The wheel finishes a 45° counterclockwise turn. A right-side score turns it clockwise. |

**New set:** The plates move 20 px inward and fade in over 200 ms. The wheel
turns 360° in 2.4 seconds. On first load, the helm also scales into place over
450 ms and the tentacle slides in over 500 ms after an 80 ms delay.

**Reduced motion:** The scores update in place. The wheel stays still, and
there are no entrance slides, score particles or expanding rings.

## Color palette

| Role | sRGB hex |
| --- | --- |
| Outline | `#202942` |
| Nameplate | `#F1D3A0` |
| Light type | `#FFFFFF` |
| Left score | `#68458F` |
| Right score | `#185F64` |
| Brass | `#E3AD4F` |
| Sand light | `#F6DEB2` |
| Sand dark | `#EAC88E` |
| Warning | `#F4BD5F` |

## Typography

| Element | Preferred family | Size | Weight |
| --- | --- | --- | --- |
| Player names | Avenir Next | 23 to 31 px | 900 |
| Scores | Arial Black | 40 px | 900 |
| Round | Avenir Next | 17 px | 700 |
| Phase | Avenir Next | 17 px | 900 |
| Tournament / event | Avenir Next | 18 / 17 px | 900 |
| Sponsor / player details | Avenir Next | 15 / 17 px | 900 / 850 |

[Plate and score styles](../../../src/overlay/templates/octagon/styles.css) · [Set entrance](../../../src/overlay/templates/octagon/animations.ts) · [Helm timing](../../../src/overlay/templates/octagon/useScoreboardAnimations.ts)
