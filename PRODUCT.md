# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Tournament stream operators running a local production scene. They need to find the correct StartGG bracket and set quickly, recover from connectivity issues, and expose a stable browser-source URL to OBS.

## Product Purpose

Tournament Overlay is a focused, read-only tournament dashboard and OBS scoreboard platform. It centralizes upstream polling on a local server, keeps operator presentation choices separate from tournament data, and restores the current scene after restart.

## Positioning

One normalized scene powers the operator dashboard and the Octagon, Minimal, Split Neutral and SmashBowl overlays. Provider adapters keep the product independent of StartGG-specific response shapes.

## Operating Context

The server, dashboard, and OBS browser source run on one operator machine. Operators browse phase groups and rounds, preview a set, explicitly take it live, monitor bracket and live-set freshness independently, adjust presentation side order, and leave the overlay URL open in OBS. Browsing never replaces the on-air set.

The sticky broadcast desk keeps **On air** and **Preview** visible while the
bracket scrolls. Operators can switch sets with **Go live**, show a hidden
scoreboard, or swap sides from the desk.
The series overlays prioritize complete names, scores, and
round context over optional player details.

Auto-live is off by default. When the provider reports the live set complete,
Auto-live starts a 10-second countdown for the selected next set. If a player
is unknown, the server checks again when the bracket refresh finishes.
The server owns the countdown, fetches fresh next-set data before switching,
and exposes cancellation and failures in the broadcast desk. Manual overrides,
hidden output, changed selections, and stale live data cancel the transition.
Saved settings survive restart, but pending countdowns do not.

## Capabilities and Constraints

- StartGG integration uses only the official GraphQL API and is read-only.
- Browser clients never contact tournament providers directly.
- Public GraphQL cannot supply live stage-strike or DSR task state.
- Provider source data remains immutable; local side swapping is presentation state.
- The first release is a local single-operator tool, not a hosted multi-user service.
- The product targets single-stream tournaments; independent multi-stream outputs
  are out of scope.
- Native release packages and portable archives include the runtime. The server
  checks for stable releases at startup at most once every 24 hours by default.
  Operators can opt out, check manually, and install between broadcasts.
- The macOS app uses a native launcher: reopening it opens the current dashboard,
  while its Quit action stops the owned local server.
- Credentials and versioned operator settings stay outside the installation;
  migrations preserve backups, and mismatched browser/server versions require an
  explicit dashboard reload or OBS source refresh.
- Upgrade instructions belong in the operator dashboard, not the broadcast
  overlay. An incompatible overlay retains its last scoreboard or stays
  transparent until a compatible scene is available.

## Brand Commitments

The Octagon overlay preserves the supplied nautical identity: deep navy framing, sand-colored printed plates, brass fittings, purple and teal player accents, helm/crest geometry, anchor and tentacle motifs, and deliberate score motion. The dashboard borrows this language selectively without sacrificing scanability.

Split Neutral pairs a meteor strike with Earth's blue horizon. SmashBowl uses a
vintage alley marquee and a blue bowling ball with the series lettering. Both
preserve Octagon's information, reading order, and fallbacks.

## Evidence on Hand

- Existing user-owned Octagon layout and logo at `/Users/davidisrawi/Workspaces/Personal/TournamentStreamHelper/custom_layouts/scoreboard_octagon`.
- No licensing terms, customer claims, benchmarks, or third-party brand permissions were supplied; none should be invented.

## Product Principles

- Make source freshness and recovery unmistakable.
- Keep the operator's next action visible and keyboard accessible.
- Preserve immutable provider truth beneath reversible presentation choices.
- Keep provider integrations behind a shared boundary that can support ParryGG later.
- Prefer a small, inspectable local system over framework weight.

## Accessibility & Inclusion

The dashboard requires WCAG-conscious contrast, visible focus, semantic controls, useful status announcements, and responsive layouts. The overlay must honor `prefers-reduced-motion`.
