import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeStartGgEvent, ProviderRegistry } from "../../providers/index.ts";
import { MemoryOperatorStore, fixtureEvent, fixtureProvider, fixtureSet } from "../../server/fixtures.test-support.ts";
import { TournamentService } from "../../server/service.ts";
import { deriveOverlayView, serverStateSchema, type ServerState } from "../../shared/contracts.ts";
import type { CommandError, PendingCommand } from "../../shared/command-tracker.ts";
import { useTournamentSocket, type SocketStatus } from "../../shared/browser-client.ts";
import { App } from "../App.tsx";
import { buildBracketPhases, poolToOpen } from "../helpers.ts";
import { useUpdates } from "../useUpdates.ts";
import { SceneRail } from "./SceneRail.tsx";

vi.mock("../../shared/browser-client.ts", () => ({
  useTournamentSocket: vi.fn(),
}));

vi.mock("../useUpdates.ts", () => ({
  useUpdates: vi.fn(),
}));

function mockUpdates(latestVersion: string | null, enabled = true): void {
  vi.mocked(useUpdates).mockReturnValue({
    enabled,
    result: latestVersion === null ? null : {
      checkedAt: "2026-12-22T12:00:00.000Z",
      installedVersion: "1.0.0",
      latestVersion,
      status: "available",
      releaseUrl: `https://github.com/DavidIsrawi/tournament-overlay/releases/tag/v${latestVersion}`,
      download: null,
      checksumsUrl: null,
    },
    error: null,
    settingsError: null,
    pending: null,
    saveEnabled: () => Promise.resolve(),
    check: () => Promise.resolve(),
  });
}

beforeEach(() => {
  mockUpdates(null);
  vi.stubGlobal("window", { location: { protocol: "http:", hostname: "localhost", origin: "http://localhost:3100" } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function scene(score: number | null = 0): ServerState {
  const service = new TournamentService(new ProviderRegistry([fixtureProvider()]), new MemoryOperatorStore(), 60_000);
  const initial = service.getState();
  service.close();
  const set = fixtureSet("match-one", "group-1", score);
  const event = {
    ...fixtureEvent(),
    phaseGroups: [{ id: "group-1", name: "Top 8", phaseName: "Top 8", setsLoaded: true, setsFetchedAt: null, sets: [set] }],
  };
  return {
    ...initial,
    event,
    operator: {
      ...initial.operator,
      selectedPhaseGroupId: set.phaseGroupId,
      selectedSetId: set.id,
      liveSelection: { providerId: event.providerId, eventInput: event.slug, phaseGroupId: set.phaseGroupId, setId: set.id },
    },
    overlay: deriveOverlayView(1, event, set, initial.operator.presentation, "fresh"),
  };
}

function takeError(setId: string, code = "request_timeout", message = "StartGG did not respond."): CommandError {
  return { code, message, command: { type: "live.take", eventId: "event-1", setId } };
}

function render(
  state: ServerState,
  pendingCommands: readonly PendingCommand[] = [],
  connected = true,
  commandError: CommandError | null = null,
): string {
  return renderToStaticMarkup(createElement(SceneRail, {
    state,
    pendingCommands,
    connected,
    send: () => true,
    commandError,
    dismissError: () => {},
  }));
}

function renderDashboard(
  state: ServerState,
  commandError: CommandError | null = null,
  socketStatus: SocketStatus = "connected",
): string {
  vi.mocked(useTournamentSocket).mockReturnValue({
    state,
    socketStatus,
    error: null,
    commandError,
    animationEvents: [],
    pendingCommands: [],
    upgradeRequired: false,
    sendCommand: () => true,
    dismissError: () => {},
  });
  return renderToStaticMarkup(createElement(App));
}

describe("bracket navigation", () => {
  const state = scene();
  const pools = fixtureEvent();
  const event = {
    ...pools,
    phaseGroups: [
      ...pools.phaseGroups.map((group, index) => ({ ...group, name: String(index + 1) })),
      { ...state.event!.phaseGroups[0]!, id: "finals", name: "1", sets: [fixtureSet("final", "finals")] },
    ],
  };

  it("groups repeated identifiers by phase and selects the saved pool", () => {
    const html = renderDashboard({
      ...state, event, operator: { ...state.operator, selectedPhaseGroupId: "group-2" },
    });
    expect(html).toContain('aria-current="page">Pools<small>2 pools</small>');
    expect(html).toContain(">Top 8<small>1 set</small>");
    expect(html).toContain("<h1>Pools · Pool 2</h1>");
    expect(html).toContain('aria-pressed="false">Pool 1</button>');
    expect(html).toContain('aria-pressed="true">Pool 2</button>');
    expect(html.match(/aria-pressed="(?:true|false)">Pool /g)).toHaveLength(2);
    expect(html).not.toContain("<small>…</small>");
  });

  it("omits the pool picker on a single-pool phase", () => {
    const html = renderDashboard({
      ...state, event, operator: { ...state.operator, selectedPhaseGroupId: "finals" },
    });
    expect(html).toContain('aria-current="page">Top 8');
    expect(html).toContain("<h1>Top 8</h1>");
    expect(html).not.toContain('aria-label="Pools"');
  });

  it("names an empty pool, but not when its sets failed to load", () => {
    const empty = (setsLoaded: boolean): string => renderDashboard({
      ...state,
      connection: { ...state.connection, status: "stale", message: "StartGG did not respond." },
      event: {
        ...event,
        phaseGroups: event.phaseGroups.map((group) =>
          group.id === "group-2" ? { ...group, setsLoaded, sets: [] } : group),
      },
      operator: { ...state.operator, selectedPhaseGroupId: "group-2" },
    });
    expect(empty(true)).toContain(
      "<h2>No pending sets in Pool 2</h2><p>You can show completed sets or check another pool.</p>",
    );
    expect(empty(false)).toContain("<h2>Sets not loaded</h2><p>StartGG did not respond.</p>");
    expect(empty(false)).not.toContain("No pending sets");
  });

  it("reopens the last pool viewed in a phase, or the first if it is gone", () => {
    const [phase] = buildBracketPhases(event.phaseGroups);
    expect(poolToOpen(phase!, "group-2")?.id).toBe("group-2");
    expect(poolToOpen(phase!, "removed")?.id).toBe("group-1");
    expect(poolToOpen(phase!, undefined)?.id).toBe("group-1");
  });

  it("keeps same-named StartGG phases separate through a server snapshot", () => {
    const normalized = normalizeStartGgEvent({
      event: {
        id: 10, name: "Singles", slug: pools.slug, tournament: { name: "Open" },
        phases: [
          { id: 100, name: "Pools", phaseGroups: { nodes: [{ id: 11, displayIdentifier: "1" }] } },
          { id: 200, name: "Pools", phaseGroups: { nodes: [{ id: 21, displayIdentifier: "1" }] } },
        ],
      },
    });
    const html = renderDashboard(serverStateSchema.parse({
      ...state, event: normalized, operator: { ...state.operator, selectedPhaseGroupId: "21" },
    }));
    expect(html).toContain(">Pools</button>");
    expect(html).toContain('aria-current="page">Pools (2)</button>');
    expect(html).toContain("<h1>Pools (2)</h1>");
    expect(html).not.toContain('aria-label="Pools"');
  });

  it("reserves real pool identifiers before labeling unnamed pools", () => {
    const nodes = [null, "1", "Unnamed 1", " ", "Pool 1", "B12"].map((displayIdentifier, id) => ({ id, displayIdentifier }));
    const normalized = normalizeStartGgEvent({
      event: {
        id: 10, name: "Singles", slug: pools.slug, tournament: { name: "Open" },
        phases: [{ id: 100, name: "Pools", phaseGroups: { nodes } }],
      },
    });
    const html = renderDashboard({
      ...state, event: normalized, operator: { ...state.operator, selectedPhaseGroupId: "0" },
    });
    const picker = html.slice(html.indexOf('aria-label="Pools"'), html.indexOf("</nav>"));
    const labels = [...picker.matchAll(/aria-pressed="(?:true|false)">([^<]+)<\/button>/g)].map(([, label]) => label);
    expect(labels).toEqual(["Unnamed 2", "Pool 1", "Unnamed 1", "Unnamed 3", "Pool 1 (2)", "Pool B12"]);
  });
});

describe("broadcast controls", () => {
  it.each([null, 0, 2])("renders scores consistently in live output, preview, and bracket: %s", (score) => {
    const html = renderDashboard(scene(score));
    expect(html.match(new RegExp(`<b>${String(score ?? 0)}</b>`, "g"))).toHaveLength(4);
    expect(html.match(new RegExp(`<strong>${String(score ?? 0)}</strong>`, "g"))).toHaveLength(2);
  });

  it("distinguishes on air from preview and labels immediate controls", () => {
    const html = render(scene());
    expect(html).toContain('aria-label="Broadcast controls"');
    expect(html).toContain('id="live-title">On air</h2>');
    expect(html).toContain('id="preview-title">Preview</h2>');
    expect(html).toContain("Already on air");
    expect(html).toContain("Changes go on air immediately");
    expect(html).toContain("Swap player sides on the overlay and in Preview");
    expect(html).not.toContain("Hide overlay");
    expect(html).not.toContain("Show overlay");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Go live<\/button>/);
  });

  it("distinguishes sponsor segments from player names without splitting a literal pipe", () => {
    const state = scene();
    const html = render({
      ...state,
      overlay: {
        ...state.overlay,
        players: [
          { ...state.overlay.players[0]!, prefix: "OUT", displayName: "PSK | WaKa" },
          { ...state.overlay.players[1]!, displayName: "A|B" },
        ],
      },
    });
    expect(html).toContain("<small>OUT | PSK | </small>WaKa");
    expect(html).toContain("<strong>A|B</strong>");
  });

  it("allows taking the same set when hidden and offers an explicit show action", () => {
    const state = scene();
    const html = render({
      ...state,
      operator: { ...state.operator, presentation: { ...state.operator.presentation, overlayVisible: false } },
    });
    expect(html).toContain(">Hidden</h2>");
    expect(html).toContain(">Show overlay</button>");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Go live<\/button>/);
    expect(html).toContain(">Go live</button>");
  });

  it("does not offer to hide the overlay while a take is pending", () => {
    const html = render(scene(), [{ commandId: "take-1", type: "live.take" }]);
    expect(html).not.toContain("Hide overlay");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Going live…<\/button>/);
    expect(html).toContain("Refreshing scores…");
  });

  it("keeps cancellation available while a hidden overlay goes live", () => {
    const state = scene();
    const html = render({
      ...state,
      operator: { ...state.operator, presentation: { ...state.operator.presentation, overlayVisible: false } },
    }, [{ commandId: "transition-1", type: "live.take" }]);
    expect(html).toContain(">Cancel transition</button>");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Cancel transition<\/button>/);
    expect(html).not.toContain(">Show overlay</button>");
  });

  it("disables live-changing controls while disconnected", () => {
    const html = render(scene(), [], false);
    expect(html).toContain(">Disconnected</h2>");
    expect(html).not.toContain("Hide overlay");
    expect(html).not.toContain("Ready to go live");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:<[^>]+>)*Swap sides<\/button>/);
    expect(html).toMatch(/role="switch"[^>]*disabled=""/);
  });

  it("limits metadata to two selections without disabling their removal", () => {
    const html = render(scene());
    expect(html).toContain("Choose up to two");
    expect(html.match(/type="checkbox"[^>]*checked=""/g)).toHaveLength(2);
    expect(html.match(/type="checkbox"[^>]*disabled=""/g)).toHaveLength(2);
    expect(html).not.toMatch(/type="checkbox"[^>]*disabled=""[^>]*checked=""/);
  });

  it("places broadcast controls before the bracket and collapses loaded-event setup", () => {
    const html = renderDashboard(scene());
    expect(html.indexOf('aria-label="Broadcast controls"')).toBeLessThan(html.indexOf('<main class="bracket"'));
    expect(html).not.toContain('class="event-loader"');
    expect(html).toContain("Change event");
  });

  it("does not call an empty preview already live", () => {
    const state = scene();
    const html = render({
      ...state,
      event: null,
      operator: { ...state.operator, selectedSetId: null, liveSelection: null },
      overlay: { ...state.overlay, setId: null, players: [null, null], status: "empty" },
    });
    expect(html).not.toContain("Already on air");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Go live<\/button>/);
    expect(html).toContain("Select a set from the bracket");
    expect(html).toContain(">No set</h2>");
  });

  it("stacks every notice outside the broadcast controls", () => {
    const state = scene();
    const html = renderDashboard({
      ...state,
      connection: { ...state.connection, status: "loading", message: "Loading Pools bracket…" },
      liveConnection: { ...state.liveConnection, status: "stale", message: "StartGG did not respond." },
    }, takeError("match-two", "request_timeout", "The previous set could not be loaded."));
    const [page, notices] = html.split('<div class="notices">');
    expect(page).not.toContain('class="notice ');
    expect(page).not.toContain("StartGG did not respond.");
    expect(notices).toContain("Loading Pools bracket…");
    expect(notices).toContain("StartGG did not respond.");
    expect(notices).toMatch(/role="alert">.*The previous set could not be loaded\..*>Dismiss<\/button>/);
  });

  it("reports a failed Go live once, in Preview while it shows that set", () => {
    const state = scene();
    const shown = renderDashboard(state, takeError("match-one"));
    expect(shown.match(/StartGG did not respond\./g)).toHaveLength(1);
    expect(shown.split('<div class="notices">')[1]).not.toContain("StartGG did not respond.");
    const elsewhere = renderDashboard(state, takeError("match-two"));
    expect(elsewhere.match(/StartGG did not respond\./g)).toHaveLength(1);
    expect(elsewhere.split('<div class="notices">')[1]).toContain("<strong>Couldn&#x27;t go live</strong>");
  });

  it("reports a dropped server once and holds other action errors until it returns", () => {
    const unconfirmed = { code: "connection_lost", message: "Check what's on air.", command: null };
    const dropped = renderDashboard(scene(), unconfirmed, "reconnecting");
    expect(dropped.match(/class="notice /g)).toHaveLength(1);
    expect(dropped).toContain("<strong>Server disconnected</strong>");
    const returned = renderDashboard(scene(), unconfirmed);
    expect(returned.match(/class="notice /g)).toHaveLength(1);
    expect(returned).toContain("<strong>Action not confirmed</strong>");
  });

  it("offers no retry for an event that can't load as entered", () => {
    const state = scene();
    const failed = (retryable: boolean) => renderDashboard({
      ...state,
      event: null,
      connection: {
        ...state.connection, status: "error", message: "Use an event URL from start.gg.",
        failure: { action: "load_event", retryable, failedAt: "2026-12-22T12:00:00.000Z" },
      },
      operator: { ...state.operator, eventInput: "https://example.com" },
    });
    expect(failed(false)).toContain("<strong>Couldn&#x27;t load event</strong>");
    expect(failed(false)).not.toContain("Try again");
    expect(failed(true)).toContain(">Try again</button>");
  });

  it("reports loading in the bracket area, or in a notice once its sets are shown", () => {
    const state = scene();
    const loading = { ...state.connection, status: "loading" as const, message: "Loading data…" };
    const first = renderDashboard({
      ...state,
      connection: loading,
      event: null,
      operator: { ...state.operator, selectedPhaseGroupId: null, selectedSetId: null },
    });
    expect(first).toContain("<p>Loading data…</p>");
    expect(first).toContain("<h2>Loading event</h2>");
    expect(first).not.toContain("No bracket loaded");
    expect(first).not.toContain('class="notice ');

    const pool = renderDashboard({
      ...state,
      connection: loading,
      event: { ...state.event!, phaseGroups: [{ ...state.event!.phaseGroups[0]!, setsLoaded: false, sets: [] }] },
    });
    expect(pool).toContain("<h2>Loading bracket</h2>");
    expect(pool.match(/Loading data…/g)).toHaveLength(1);

    const refresh = renderDashboard({ ...state, connection: loading });
    expect(refresh).toContain('class="set-card');
    expect(refresh).toMatch(/class="notice notice--info" role="status">.*Loading data…/);
  });

  it("disables refreshing until there is an event to refresh", () => {
    const state = scene();
    const disabled = (eventInput: string, pendingCommands: readonly PendingCommand[] = []): boolean =>
      /<button[^>]*disabled=""[^>]*>(?:<[^>]+>)*Refresh data<\/button>/.test(render({
        ...state,
        event: pendingCommands.length > 0 ? state.event : null,
        operator: { ...state.operator, eventInput },
      }, pendingCommands));
    expect(disabled("")).toBe(true);
    expect(disabled("tournament/saved/event/failed-restore")).toBe(false);
    expect(disabled("tournament/current/event/a", [{ commandId: "load", type: "event.load" }])).toBe(true);
  });

  it("announces an update until that version is dismissed", () => {
    const state = scene();
    const notice = /class="notice notice--info" role="status">.*Version 1\.1\.0<.*>View<\/button>.*>Dismiss<\/button>/;
    mockUpdates("1.1.0");
    expect(renderDashboard(state)).toMatch(notice);
    expect(renderDashboard({ ...state, providers: [] })).toMatch(notice);

    vi.stubGlobal("window", { ...window, localStorage: { getItem: () => "1.1.0" } });
    const dismissed = renderDashboard(state);
    expect(dismissed).not.toContain("notice--info");
    expect(dismissed).toContain("Update available · v1.1.0");

    mockUpdates("1.2.0");
    expect(renderDashboard(state)).toContain(">Version 1.2.0<");
    mockUpdates("1.2.0", false);
    expect(renderDashboard(state)).not.toContain("notice--info");
  });

  it("offers a retry only for the preview that failed to go live", () => {
    const state = scene();
    const next = fixtureSet("match-two");
    const event = { ...state.event!, phaseGroups: [{ ...state.event!.phaseGroups[0]!, sets: [next] }] };
    const withFailure = (setId: string) => render(
      { ...state, event, operator: { ...state.operator, selectedSetId: next.id } }, [], true, takeError(setId),
    );
    expect(withFailure(next.id)).toContain(">Retry going live</button>");
    expect(withFailure(next.id)).not.toContain("Ready to go live");
    expect(withFailure("other")).toContain(">Go live</button>");
    expect(withFailure("other")).toContain("Ready to go live");
  });

  it("keeps auto-live opt-in and explains provider-confirmed completion", () => {
    const html = render(scene());
    expect(html).toContain('role="switch"');
    expect(html).toContain("StartGG marks the");
    expect(html).toContain("cancellable 10-second countdown");
    expect(html).toContain('aria-describedby="auto-take-help"');
    expect(html).not.toContain("Cancel auto-live");
  });

  it("keeps the enabled auto-live mode visible without opening settings", () => {
    const state = scene();
    const next = fixtureSet("match-two");
    const event = {
      ...state.event!,
      phaseGroups: [{ ...state.event!.phaseGroups[0]!, sets: [next] }],
    };
    const configured = {
      ...state,
      event,
      operator: { ...state.operator, selectedSetId: next.id, autoTakeEnabled: true },
    };
    const html = render(configured);
    expect(html).toMatch(/role="switch"[^>]*checked=""/);
    expect(html).toContain("Ready to go live");
    expect(renderDashboard(configured)).toContain("Auto-live puts it on air after a 10-second countdown.");
  });

  it("keeps immediate actions outside collapsed appearance and OBS settings", () => {
    const html = render(scene());
    const [toolbar, settings] = html.split('<div id="scene-settings" hidden="">');
    expect(toolbar).toContain('aria-expanded="false" aria-controls="scene-settings"');
    expect(toolbar).toContain(">Swap sides</button>");
    expect(toolbar).toContain(">Refresh data</button>");
    expect(html).not.toContain("Restore previous");
    expect(toolbar).toContain('role="switch"');
    expect(settings).toContain('aria-label="Appearance settings"');
    expect(settings).toContain('aria-label="OBS source settings"');
    expect(html).toContain(">Octagon</button>");
    expect(html).toContain(">Minimal</button>");
    expect(html).toContain(">Split Neutral</button>");
    expect(html).toContain(">SmashBowl</button>");
    expect(html).toContain("Player details");
    expect(html).toContain(">Copy URL</button>");
    expect(html).toContain(">Open overlay</a>");
    expect(html.match(/Changes go on air immediately/g)).toHaveLength(1);
  });

  it("shows a cancellable countdown outside collapsed settings", () => {
    const html = render({
      ...scene(),
      autoTake: { status: "countdown", eventId: "event-1", setId: "match-two", takeAt: new Date(Date.now() + 10_000).toISOString() },
    });
    expect(html).toContain("Going live in 10s");
    expect(html).toContain("Cancel auto-live");
    expect(html.indexOf("Cancel auto-live")).toBeLessThan(html.indexOf('id="scene-settings"'));
  });

  it("keeps cancellation available while automatically fetching", () => {
    const html = render({
      ...scene(),
      autoTake: { status: "taking", eventId: "event-1", setId: "match-two", takeAt: new Date().toISOString() },
    });
    expect(html).toContain("Refreshing scores…");
    expect(html).toContain(">Cancel auto-live</button>");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Cancel auto-live<\/button>/);
    expect(html).not.toContain("Hide overlay");
  });

  it("shows manual and automatic failures the same way, and says when only the save failed", () => {
    const state = scene();
    const next = fixtureSet("match-two");
    const ready = {
      ...state,
      event: { ...state.event!, phaseGroups: [{ ...state.event!.phaseGroups[0]!, sets: [next] }] },
      operator: { ...state.operator, selectedSetId: next.id },
    };
    const manual = render(ready, [], true, takeError(next.id));
    expect(manual).toMatch(/role="alert">Couldn&#x27;t go live\. StartGG did not respond\.<\/p><button[^>]*>Dismiss<\/button>/);
    expect(manual).toContain(">Retry going live</button>");
    expect(render({
      ...ready, autoTake: { status: "error", code: "request_timeout", message: "StartGG did not respond." },
    })).toBe(manual);

    const unsaved = render(state, [], true, takeError("match-one", "persistence_failed", "Settings could not be saved."));
    expect(unsaved).toContain('role="alert">Settings could not be saved.');
    expect(unsaved).not.toContain("Couldn&#x27;t go live");
    expect(unsaved).not.toContain("Retry going live");
  });
});
