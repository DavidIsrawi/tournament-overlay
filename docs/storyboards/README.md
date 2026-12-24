# Overlay storyboards

Each board shows the same play: the left player breaks a 1:1 tie. Open the PNG
to share the design or the Markdown spec to look up a color, timing or font.

| Series | Storyboard | Design spec | Score change |
| --- | --- | --- | --- |
| Octagon | [PNG](octagon/storyboard.png) | [Markdown](octagon/design.md) | The score pops and the helm turns 45° in 620 ms. |
| Split Neutral | [PNG](split-neutral/storyboard.png) | [Markdown](split-neutral/design.md) | A spark hits the score at 160 ms. The flare clears by 420 ms. |
| SmashBowl | [PNG](smashbowl/storyboard.png) | [Markdown](smashbowl/design.md) | The digit changes immediately. Three lamps light in sequence over 320 ms. |

## Reading a board

The top of each board identifies the series. **On air** shows the upper strip
of a transparent 1920 × 1080 OBS source over sample scenery. The row below it
shows the lower-left tournament and event plate, connection warning and player
details. The scenery and example players are for illustration only.

**Score change** shows four frames with elapsed times measured from the score
update. Read the new-set and reduced-motion notes directly underneath. At the
bottom, **Color palette** lists nine sRGB hex values. The first five roles
always appear in this order: outline, nameplate, light type, left score, right
score. **Typography** gives the preferred family, size in CSS pixels and weight
at native resolution.

## Shared layout and behavior

- The [series scoreboard](../../src/overlay/templates/SeriesScoreboard.tsx)
  places the round above the phase at the upper left. Two 500 px wide
  player plates flank the crest. They are 64 px tall, or 56 px in Octagon. The
  scores sit at the inner ends. Swapping players keeps the colors on their
  original sides.
- The 256 × 64 px event plate sits 27 px from the left and bottom edges.
  Tournament and event names truncate independently. The whole stage scales
  together when the browser source changes size.
- Player names fit from 31 px down to 23 px. Sponsor tags use the remaining
  space. Up to two selected details appear below each player: seed, pronouns,
  country or social handle. Missing or oversized details disappear as a whole.
- Unresolved players show `TBD` and `—`. A loaded player with no reported score
  starts at `0`. Empty context reads `Waiting for set` / `Operator dashboard`
  and `Tournament Overlay` / `No event loaded`.
- The warning below the scores reads `Server reconnecting` when the overlay loses
  its connection and disappears on recovery. Stale tournament data and failed
  updates appear only in the dashboard.

## Updating a storyboard

Every new overlay needs `docs/storyboards/<template-id>/storyboard.png` and
`design.md`. Include both in the same PR as any material change to layout,
artwork, typography, palette or motion. For a shared change, update every
affected design. Internal refactors with no visible effect need no new export.

1. Use an existing board as the layout reference. Capture the overlay at
   1920 × 1080 with sample players and two details per side. Keep scenery out
   of the transparent source.
2. Show the left score going from 1 to 2 while the right stays at 1. Include
   the starting frame, two meaningful moments and the settled state. Check
   the timing against the implementation, including a new set and reduced motion.
3. Export a **2400 × 2660 px PNG**. Keep the section order and swatch positions
   above. Mirror the labels, timings, hex values and type settings in `design.md`.
4. Link new entries here and in the [root gallery](../../README.md#overlay-storyboards).
   Keep the files in `docs/`, outside the application bundle. Create PDFs or
   video previews for sharing only when needed.
