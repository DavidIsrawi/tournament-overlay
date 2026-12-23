# Tournament Overlay

A local, read-only tournament operator dashboard and OBS browser-source overlay. One Node server owns provider access, polling, presentation state, persistence, and live updates; browser clients never contact StartGG.

## Overlay storyboards

Compare the [tournament series](docs/storyboards/README.md) or open a board to
see the on-air layout, score animation, color palette and typography.

| [Octagon](docs/storyboards/octagon/design.md) | [Split Neutral](docs/storyboards/split-neutral/design.md) | [SmashBowl](docs/storyboards/smashbowl/design.md) |
| --- | --- | --- |
| [![Octagon storyboard with sand nameplates and a brass helm](docs/storyboards/octagon/storyboard.png)](docs/storyboards/octagon/storyboard.png) | [![Split Neutral storyboard with a meteor and Earth crest](docs/storyboards/split-neutral/storyboard.png)](docs/storyboards/split-neutral/storyboard.png) | [![SmashBowl storyboard with bowling lanes and a blue ball](docs/storyboards/smashbowl/storyboard.png)](docs/storyboards/smashbowl/storyboard.png) |

## Install a release

Download the package for your computer from
[GitHub Releases](https://github.com/DavidIsrawi/tournament-overlay/releases).
Release packages include Node.js; you do not need to install a runtime.

| Computer | Recommended download | Installation |
| --- | --- | --- |
| macOS Apple Silicon | `tournament-overlay-macos-arm64.dmg` | Open the disk image, drag **Tournament Overlay.app** to Applications, eject the image, and launch the installed app. |
| macOS Intel | `tournament-overlay-macos-x64.dmg` | Use the same drag-to-Applications flow. |
| Windows x64 | `tournament-overlay-windows-x64-setup.exe` | Run the per-user installer, then launch Tournament Overlay from the Start Menu. |
| Linux x64 | `tournament-overlay-linux-x64.tar.gz` | Extract the complete archive and run `./TournamentOverlay` from its directory. |

Portable archives remain available for macOS and Windows. Keep the executable
and its `public/` directory together; copying just the executable is not enough.
The app opens your dashboard in the default browser. The default OBS browser
source remains <http://127.0.0.1:3100/overlay/>.

These packages are not publisher-signed or notarized: macOS builds are ad-hoc
signed and Windows builds are unsigned. Operating-system security warnings may
appear. `SHA256SUMS.txt` lets you check download integrity; checksums are not a
replacement for publisher signatures.

## Quick start (development)

Requires Node.js 24 LTS and npm 11 or newer.

```bash
cp .env.example .env
npm install
npm run dev
```

Open:

- Dashboard: <http://127.0.0.1:5173>
- Overlay: <http://127.0.0.1:5174/overlay/>
- Local server: <http://127.0.0.1:3100>

## StartGG setup

1. Sign in at [start.gg](https://www.start.gg/).
2. Open **Developer Settings** from your profile and create an API token.
3. Start the app and paste the token into the first-run setup screen. For
   development, you can instead copy `.env.example` to `.env` and set
   `STARTGG_API_TOKEN`.
4. In the dashboard, choose **StartGG**, enter an event URL or slug, and load it.
5. Choose a phase by name. Repeated names get a number, such as **Pools (2)**.
   If a phase has multiple pools, the first opens by default and the bracket
   heading names the one you're viewing. Switch with the pool buttons, which
   scroll sideways when they don't all fit. Returning to a phase reopens the
   last pool you viewed there. Search covers the selected pool only. Pools
   without an identifier appear as **Unnamed 1**, **Unnamed 2**, and so on.
6. Select a set to preview, then press **Go live** to put it on air.

Browsing sets, phases, or another event never replaces the set on air.
**Go live** fetches the latest scores before switching. If the fetch fails,
the previous set stays on air and Preview says why. Choose **Retry going live**
to try again, or **Dismiss** the message. It also clears once that set goes on air,
an Auto-live countdown starts for it, or you select another set.
Side swaps and overlay-design changes go on air immediately.

Loaded players without a reported score display `0` in the bracket, Preview,
and the overlay. Unresolved players keep a placeholder until they are known.

The **On air / Preview** desk stays above the bracket while you scroll,
including on narrow screens. Event loading collapses after setup; open
**Change event** to browse another event without replacing the set on air.
The current bracket and Preview stay in place until the new event is found, so
a mistyped URL doesn't clear them.
The toolbar keeps **Swap sides**, **Refresh data**, and **Auto-live** in reach as you scroll through sets. Open **Settings**
to change the overlay design or player details, or to copy the OBS URL.
On short windows, the broadcast desk scrolls as one viewport-bounded area so
every setup control remains reachable. On taller windows, primary controls
remain visible above the separately scrolling settings.

- The dashboard has no control for hiding the overlay. If an older version or a
  protocol command hid it, **Show overlay** puts it back on air. Scores continue
  to update while it's hidden.
- **Go live** also shows a hidden overlay. While that switch is in progress,
  **Cancel transition** stops it and keeps the overlay hidden.
- Octagon, Split Neutral and SmashBowl display up to two player details: seed, pronouns, country,
  or social handle. The default is seed and pronouns. Missing details and details
  that cannot fit are omitted as a whole, never shown as clipped fragments.
- **Auto-live** is off by default. Enable it and select an unfinished next set
  before the on-air set ends. When StartGG reports that set complete, the
  dashboard starts a cancellable 10-second countdown. If a player is still
  unknown, the server checks the selection again after the bracket refresh
  and starts the countdown only if both players are known. The server
  then fetches fresh next-set data before switching and saves the set now on air.
  Scores alone do not trigger this action.
- **Cancel auto-live**, **Go live**, **Refresh data**, changing the event, phase,
  pool, or selected set, turning the setting off, and stale on-air scores cancel
  the automatic transition. Completed or unresolved next sets never go live
  automatically. Preview reports failures the same way as for **Go live**.
  Auto-live never interrupts a manual switch. A failed
  save remains visible even if auto-live was cancelled after the switch.
  The setting is saved, but countdowns are not resumed after restart or started
  for an on-air set that was already completed when restored.

The setup screen stores the token in the current user's local configuration
directory with owner-only file permissions. It is read only by the server and
is never included in browser state, sent to OBS, or written to the operator
state file. Keep the local configuration and `.env` private. The adapter calls
only the official read-only GraphQL endpoint,
`https://api.start.gg/gql/alpha`, and contains no mutations or undocumented
website calls.

Accepted event inputs include:

```text
https://www.start.gg/tournament/genesis-9/event/melee-singles
tournament/genesis-9/event/melee-singles
genesis-9/event/melee-singles
```

An absent token, invalid input, provider error, or stale connection is reported explicitly in the dashboard.
Each notice names what failed, such as **Couldn't refresh bracket**, and gives the reason.
**Try again** appears only when it can work. It refreshes the bracket and keeps your place.
After a failed event load, it loads the event in the field instead if you've edited it.
If StartGG rejects the token, choose **API token** in the header to replace it.

## Production

```bash
npm run build
npm start
```

The production server serves:

- Dashboard: <http://127.0.0.1:3100/>
- Overlay: <http://127.0.0.1:3100/overlay/>
- Health JSON: <http://127.0.0.1:3100/api/health>
- Installed version and platform: <http://127.0.0.1:3100/api/app>
- WebSocket: `ws://127.0.0.1:3100/ws`

Use **Copy URL** or **Open overlay** under the dashboard's **Settings → OBS source** instead of constructing the URL manually.

## Local executable

Build a native executable package for the current operating system and CPU:

```bash
npm run build:executable
```

The package is written to `dist/executable/` and contains the executable plus
the static `public/` directory. It bundles the Node runtime, so the destination
machine does not need Node.js installed. Launching the executable starts the
local server, opens the dashboard in the default browser, and keeps the OBS URL
available at <http://127.0.0.1:3100/overlay/> while the process is running.

Build each release on its target operating system; the injected Node executable
is platform- and architecture-specific.

Tagged versions matching `v*` are built and smoke-tested by GitHub Actions for
macOS Apple Silicon, macOS Intel, Windows x64, and Linux x64. The workflow
publishes each archive and a `SHA256SUMS.txt` file to the corresponding GitHub
Release. The macOS executables are ad-hoc signed; public distribution without a
Gatekeeper warning requires a Developer ID certificate and notarization.

After building the executable, `npm run package:release` creates native packages
and portable archives in `dist/release/` for the current platform. The release
workflow packages each target before publishing the downloads and checksums.
macOS packaging uses the Xcode Command Line Tools (`swiftc`), `codesign`,
`hdiutil`, and `plutil`. The native AppKit launcher handles Finder reopen events,
reopens the existing dashboard, and owns the server process. **Quit Tournament
Overlay** (or the Dock's Quit action) stops both the app and its server. Closing
the browser alone leaves the server running.
Windows packaging requires Inno Setup
6 (`ISCC_PATH` can point to `ISCC.exe`); the release workflow locates it or installs
it if absent. The installer defaults to `%LOCALAPPDATA%\Programs\Tournament Overlay`
and refuses to replace or uninstall a running executable.

## Updates and saved settings

By default, the local server checks GitHub for a newer stable release when it
starts, at most once every 24 hours. If a release is available, the dashboard
shows a notice. Select **View** to see the release notes, download, and
installation steps, or **Dismiss** to hide the notice until a newer version is
released. The **Update available** badge stays in the dashboard header and on the
first-run screen. Update notices never appear in OBS.

To opt out, open **About & updates** (or the **Update available** badge) and
turn off **Check GitHub for updates on startup**. You can still use **Check for
updates** at any time. Manual checks reuse successful results for five minutes.
No GitHub account or token is needed. Instances using the same settings file
share the opt-out and the 24-hour limit. You can change the preference or check
manually while a startup check runs. Failed attempts count toward the limit
but keep the last successful result and never interrupt the broadcast.

When available, the download action selects a native package for the running
server's platform and architecture, not the browser's device. If no matching
asset is listed, use the release page to choose a compatible download.
There is no automatic package download, installation, or restart.

Upgrade between broadcasts:

1. Read the release notes and download the new package.
2. Finish the broadcast and stop the running application. Closing the dashboard
   tab does not stop the server. For a portable console launch, press `Ctrl+C`.
   On macOS, choose **Quit Tournament Overlay** from the application menu or
   **Quit** from its Dock menu before replacing the app. When upgrading from the
   earlier headless app wrapper, stop `TournamentOverlay` in Activity Monitor once.
3. Replace the complete macOS app or run the Windows installer. For a portable
   installation, extract the new release into a separate directory; do not copy
   a new executable over an old `public/` folder.
4. Reopen the application, reload the dashboard, and refresh the OBS browser
   source. Keep the existing OBS URL unless you intentionally changed `PORT`.

By default, credentials and operator settings are outside the installation:

| Platform | User configuration directory |
| --- | --- |
| macOS | `~/Library/Application Support/Tournament Overlay/` |
| Windows | `%APPDATA%\Tournament Overlay\` |
| Linux | `$XDG_CONFIG_HOME/tournament-overlay/`, or `~/.config/tournament-overlay/` |

`config.json` contains the StartGG token; `operator-state.json` contains the
Preview and on-air selections and presentation settings. `updates.json` stores the
startup check preference, last attempt time, and cached release information.
With a custom `CONFIG_FILE`, the update file is `<CONFIG_FILE>.updates.json`.
Replacing the application does not replace these files. The Windows uninstaller
preserves them.
Custom `CONFIG_FILE` and `STATE_FILE` paths remain your responsibility; keep
them outside any installation directory you replace.

Saved operator state uses a versioned format. A migration backs up the original
file before rewriting it, and unknown newer formats are rejected rather than
overwritten. The current envelope is
`{ "schemaVersion": 2, "appVersion": "...", "operator": { ... } }`.
Unversioned files (schema 0) and schema-1 files migrate with their existing
selections preserved. New fields default to a visible overlay, seed/pronoun details,
and no previous on-air set. Their exact original bytes are backed up beside
the state file as `operator-state.json.schema-0.<timestamp-ms>.<uuid>.bak` or
`operator-state.json.schema-1.<timestamp-ms>.<uuid>.bak`, with owner-only
permissions. Backups are not automatically deleted; loading an already-current
format does not create another backup just because the app version changed.
If settings cannot be loaded, the dashboard reports the failure
and blocks further changes. Downgrades are not automatically safe: stop the
application and preserve the current state before restoring a backup compatible
with the older release. Restoring a backup loses changes made since that backup.
Never restore an old application over newer state
without checking format compatibility.

The server also checks version/protocol manifests in both browser bundles.
Missing or mismatched bundles require reinstalling the complete release (or
`npm run build` in a source checkout). Browser entry pages are not cached across
upgrades. Upgrade and OBS refresh instructions appear only in the operator
dashboard, never on the broadcast overlay. An incompatible overlay keeps
showing the last state it received, including the placeholder if nothing was on
air. If it never received any state, it stays transparent.
Neither client automatically reloads during a broadcast.

## Creating a release

Create a release from a clean, synchronized `main` branch with one semantic
version flag:

```bash
npm run release -- --patch
npm run release -- --minor
npm run release -- --major
```

The wrapper fetches tags, confirms local `main` exactly matches `origin/main`,
runs lint, tests, and the production build, then uses `npm version` to update
`package.json` and `package-lock.json`. It creates a `Release vX.Y.Z` commit and
annotated `vX.Y.Z` tag, then atomically pushes both. Use `--dry-run` with a
version flag to run every check without changing or pushing anything.

## OBS browser source

1. Run the production server.
2. Add an OBS **Browser** source.
3. Use `http://127.0.0.1:3100/overlay/`.
4. Set width to `1920` and height to `1080`.
5. Enable **Refresh browser when scene becomes active** if desired.

The page background is transparent. The overlay reconnects automatically and receives a complete snapshot after reconnecting; it never contacts StartGG directly.

Choose **Octagon**, **Minimal**, **Split Neutral**, or **SmashBowl** under
**Settings → Appearance** to switch the existing OBS source immediately. To pin a
source to one design, append `?template=octagon`, `?template=minimal`,
`?template=split-neutral`, or `?template=smashbowl` to its URL. A hidden
overlay stays hidden in every design, including pinned sources.

Octagon, Split Neutral and SmashBowl keep player scores and round context at the
top, with the tournament/event bar in the bottom-left corner. Tournament and bracket titles
occupy separate lines in a 256px-wide, 64px-high plate on the 1920x1080 canvas.
The width matches the top-left round plate. It stays left
of the character HUD and away from centered player cameras in the reference
stream layout. Each title is ellipsized independently when needed. Standard
round names use `WR 2`, `LR 3`, `Winners Quarters`/`Losers Quarters`,
`Winners Semis`/`Losers Semis`, and `GF Reset`. Finals use the full labels
`Winners Finals`, `Losers Finals`, and `Grand Finals`.
Numbered rounds without a bracket side use `R 4`. Custom round names and pool
qualifiers are preserved, and the full round name remains in the title attribute.

## Architecture

```text
src/
  server/        Fastify API, WebSocket hub, polling, state, static hosting
  dashboard/     React/Vite operator surface
  overlay/       Shared OBS runtime and repository-hosted template registry
  providers/     Provider interface, registry, and StartGG adapter
  shared/        Domain contracts, message schemas, and browser socket client
```

The server is the single authority. A provider returns normalized immutable source data. Local `PresentationState` separately records selected sides and safe overrides. `deriveOverlayView` combines them into the stable provider-neutral contract broadcast to both clients. Swapping sides therefore cannot mutate entrant or set data.

`TournamentService` coordinates commands, saved operator state, and publication.
`BracketController` owns preview loading, pagination, cache refresh, and request
cancellation through a narrow state interface that cannot change live selections
or presentation. `LiveScene` independently owns broadcast transitions and polling.
Pure bracket-data helpers merge provider results without mutating cached data.
Both controllers share provider recovery rules; all snapshots still come from
the same `StateHub`.

Operator choices are persisted atomically to `operator-state.json` in the
current user's configuration directory, or the path specified by `STATE_FILE`.
The file contains separate Preview and on-air provider/event/pool/set selections,
the previous on-air selection, and presentation choices (including visibility and
metadata fields); it never contains credentials. Preview and on-air selections
restore independently after restart, and a hidden overlay stays hidden.

Operator and credential stores share private atomic-write helpers: exclusively
created temporary files, owner-only permissions, a file sync before replacement,
and cleanup on failure. Each store serializes its operations so concurrent
requests cannot race on its saved file. The server binds its listening port
before restoring operator state or starting polling; a failed startup closes
its allocated resources instead of leaving a second background poller running.

### Live protocol

Clients connect to `/ws` and identify themselves:

```json
{"type":"client.hello","appVersion":"<installed package version>","protocolVersion":10,"client":"dashboard"}
```

The server answers with the complete current state:

```ts
{ type: "state.snapshot"; state: ServerState }
```

The hello must match both the installed application version and protocol version.
A mismatch returns `command.error` with code `client_version_mismatch` and closes
the socket with code `4006`, before accepting commands or sending state.
Snapshots include `appVersion` so clients can also detect an incompatible server.

Dashboard commands are correlated:

```json
{
  "type":"command",
  "commandId":"operator-42",
  "command":{"type":"overlay.select","templateId":"minimal"}
}
```

The server broadcasts `state.snapshot` when state changes and responds with
`command.ack` after a command completes, including persistence, or a correlated
`command.error` on failure. An acknowledgment is not merely receipt of a command;
a failed or superseded provider load is not acknowledged as successful. Recent
command IDs are deduplicated within a connection. The dashboard tracks pending
commands and never automatically replays them after disconnect, since the
operation may already have changed what is on air.

`set.select` changes only Preview. To put the set on air, send
`{"type":"live.take","eventId":"<current-event-id>","setId":"<preview-set-id>"}`.
Use `{"type":"overlay.visibility","visible":false}` to hide the overlay, or
`{"type":"live.restore"}` to fetch and restore the previous on-air set.
`{"type":"presentation.metadata","fields":["seed","pronouns"]}` selects up to
two distinct player detail fields; the other choices are `country` and `social`.
Minimal does not display player details.
The state carries separate `connection` (bracket) and `liveConnection`
(on-air set) freshness. After a failure, `connection.failure` names the action
that failed, when it failed, and whether retrying can work. All messages are validated against the shared Zod
contracts. Reconnect uses bounded exponential delay and always resynchronizes
from a full snapshot.

## Polling and rate limits

- Event metadata loads first; sets are fetched lazily for the selected pool.
- Pool pages are requested sequentially through a shared one-request-per-second limiter.
- Requests for the on-air set and for the set going live get the next available
  slot ahead of bracket and preview requests. All requests share the same rate
  limit and honor `Retry-After`.
- List queries fetch lightweight entrant data; full profiles load only for the selected set.
- The server polls the on-air set every 5 seconds by default (`POLL_INTERVAL_MS`),
  independently of bracket navigation or failed refreshes.
- A separate preview set refreshes every 10 seconds. During an Auto-live
  countdown, the final score check before going live replaces preview polling.
- The visible pool refreshes every 15 seconds and when the on-air set
  finishes in the same event. Background updates keep cached sets visible
  without a loading notice. Failures still appear on the dashboard.
  Cached pools reload on return once their
  `setsFetchedAt` timestamp expires. Individual set polls do not advance
  bracket freshness.
- Transient bracket-load and on-air set failures retry automatically; invalid
  input, missing credentials, and missing resources require operator action.
  If **Change event** can't find the new event, it isn't retried automatically
  and the current bracket resumes refreshing. Once the event is found, a failed
  pool load retries as usual.
- Provider failures use bounded exponential backoff, capped at 120 seconds.
- Connection state distinguishes idle, loading, fresh, stale, and error, with the last successful update exposed to clients.
- Event metadata paginates pools as well as sets. Multi-participant
  entrants retain their team name instead of taking the first player's identity.

This keeps StartGG request volume independent of dashboard or overlay client count. Operators should still choose an interval appropriate for their event and StartGG allowance.

## Add an overlay design

1. Add a self-contained component, stylesheet, and assets under `src/overlay/templates/<id>/`.
2. Add its public metadata and ID to `src/shared/overlay-templates.ts`.
3. Register its lazy import in `src/overlay/registry.ts`.
4. Render only the provider-neutral `OverlayView` passed to the template.
5. Include a [storyboard and design spec](docs/storyboards/README.md#updating-a-storyboard) in the same pull request. Update both when a change materially affects the design or motion.

The dashboard automatically builds its design switcher from the shared metadata. Templates reuse the same WebSocket connection, scaling, loading state, and stable `/overlay/` OBS URL.

## Add a provider

1. Implement `TournamentDataProvider` in `src/providers`.
2. Parse and validate the provider's response inside that adapter.
3. Normalize it to `NormalizedEvent` and `NormalizedSet`; do not export provider-specific API types.
4. Register the adapter in `createProviderRegistry`.
5. Add the provider ID to the shared contract and dashboard selector.
6. Add adapter normalization fixtures and error-path tests.

This provider-neutral path is intended for a future ParryGG implementation. Dashboard, overlay, persistence, polling, and WebSocket code should not need provider-specific branches.

## Development commands

```bash
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

CI runs install, lint, typecheck, tests, and build on Node 24.

## Current limitations

- StartGG is read-only.
- Public StartGG GraphQL does not expose live stage-strike, DSR task state, or the complete TournamentStreamHelper workflow; those features are intentionally outside this MVP.
- Large pools can take time to load because StartGG pages are fetched conservatively to stay within provider limits.
- Optional entrant metadata such as pronouns, social handle, and location is shown only when a provider supplies it.
- The server is local and single-operator; it has no authentication or remote multi-user conflict model.
