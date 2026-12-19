import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeStartGgEvent, ProviderRegistry } from "../../providers/index.ts";
import { MemoryOperatorStore, fixtureEvent, fixtureProvider, fixtureSet } from "../../server/fixtures.test-support.ts";
import { TournamentService } from "../../server/service.ts";
import { deriveOverlayView, serverStateSchema, type ServerState } from "../../shared/contracts.ts";
import type { PendingCommand } from "../../shared/command-tracker.ts";
import { useTournamentSocket } from "../../shared/browser-client.ts";
import { App } from "../App.tsx";
import { SceneRail } from "./SceneRail.tsx";

vi.mock("../../shared/browser-client.ts", () => ({
  useTournamentSocket: vi.fn(),
}));

beforeEach(() => {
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

function render(state: ServerState, pendingCommands: readonly PendingCommand[] = [], connected = true): string {
  return renderToStaticMarkup(createElement(SceneRail, {
    state,
    pendingCommands,
    connected,
    send: () => true,
    error: null,
    failedCommand: null,
    dismissError: () => {},
  }));
}

function renderDashboard(state: ServerState): string {
  vi.mocked(useTournamentSocket).mockReturnValue({
    state,
    socketStatus: "connected",
    error: null,
    failedCommand: null,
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

  it("groups repeated identifiers by phase and selects the saved group", () => {
    const html = renderDashboard({
      ...state, event, operator: { ...state.operator, selectedPhaseGroupId: "group-2" },
    });
    expect(html).toContain('aria-current="page">Pools<small>2 groups</small>');
    expect(html).toContain(">Top 8<small>1 set</small>");
    expect(html).toContain('<option value="group-1">1</option>');
    expect(html).toContain('<option value="group-2" selected="">2</option>');
    expect(html).not.toContain('<option value="finals"');
    expect(html).not.toContain("<small>…</small>");
  });

  it("omits the group picker on a single-group phase", () => {
    const html = renderDashboard({
      ...state, event, operator: { ...state.operator, selectedPhaseGroupId: "finals" },
    });
    expect(html).toContain('aria-current="page">Top 8');
    expect(html).not.toContain(">Group</span>");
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
    expect(html).not.toContain(">Group</span>");
  });

  it("reserves real group identifiers before labeling unnamed groups", () => {
    const nodes = [null, "1", "Unnamed 1", " ", "Pools"].map((displayIdentifier, id) => ({ id, displayIdentifier }));
    const normalized = normalizeStartGgEvent({
      event: {
        id: 10, name: "Singles", slug: pools.slug, tournament: { name: "Open" },
        phases: [{ id: 100, name: "Pools", phaseGroups: { nodes } }],
      },
    });
    const html = renderDashboard({
      ...state, event: normalized, operator: { ...state.operator, selectedPhaseGroupId: "0" },
    });
    expect(html).toContain('<option value="0" selected="">Unnamed 2</option>');
    expect(html).toContain('<option value="1">1</option>');
    expect(html).toContain('<option value="2">Unnamed 1</option>');
    expect(html).toContain('<option value="3">Unnamed 3</option>');
    expect(html).toContain('<option value="4">Pools</option>');
  });
});

describe("broadcast controls", () => {
  it.each([null, 0, 2])("renders scores consistently in live output, preview, and bracket: %s", (score) => {
    const html = renderDashboard(scene(score));
    expect(html.match(new RegExp(`<b>${String(score ?? 0)}</b>`, "g"))).toHaveLength(4);
    expect(html.match(new RegExp(`<strong>${String(score ?? 0)}</strong>`, "g"))).toHaveLength(2);
  });

  it("distinguishes live output from preview and labels immediate controls", () => {
    const html = render(scene());
    expect(html).toContain('aria-label="Broadcast controls"');
    expect(html).toContain('id="live-title">On air</h2>');
    expect(html).toContain('id="preview-title">Preview</h2>');
    expect(html).toContain("Already on air");
    expect(html).toContain("Applies live");
    expect(html).toContain("Swap player sides on the live overlay and preview");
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

  it("does not offer to hide the output while a take is pending", () => {
    const html = render(scene(), [{ commandId: "take-1", type: "live.take" }]);
    expect(html).not.toContain("Hide overlay");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Going live…<\/button>/);
    expect(html).toContain("Refreshing scores…");
  });

  it.each(["live.take", "live.restore"] as const)("keeps cancellation available for a hidden %s", (type) => {
    const state = scene();
    const html = render({
      ...state,
      operator: { ...state.operator, presentation: { ...state.operator.presentation, overlayVisible: false } },
    }, [{ commandId: "transition-1", type }]);
    expect(html).toContain(">Cancel transition</button>");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Cancel transition<\/button>/);
    expect(html).not.toContain(">Show overlay</button>");
  });

  it("disables live-changing controls while disconnected", () => {
    const html = render(scene(), [], false);
    expect(html).toContain(">Disconnected</h2>");
    expect(html).not.toContain("Hide overlay");
    expect(html).not.toContain("Ready to broadcast");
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

  it("keeps command failures inside the persistent broadcast controls", () => {
    const html = renderToStaticMarkup(createElement(SceneRail, {
      state: scene(),
      pendingCommands: [],
      connected: true,
      send: () => true,
      error: "The previous set could not be loaded.",
      failedCommand: { type: "live.restore" },
      dismissError: () => {},
    }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("The previous set could not be loaded.");
    expect(html.indexOf('role="alert"')).toBeLessThan(html.indexOf('id="live-title"'));
  });

  it("offers a retry only for the preview that failed to go live", () => {
    const state = scene();
    const next = fixtureSet("match-two");
    const event = { ...state.event!, phaseGroups: [{ ...state.event!.phaseGroups[0]!, sets: [next] }] };
    const withFailure = (setId: string) => renderToStaticMarkup(createElement(SceneRail, {
      state: { ...state, event, operator: { ...state.operator, selectedSetId: next.id } },
      pendingCommands: [],
      connected: true,
      send: () => true,
      error: "Scores unavailable",
      failedCommand: { type: "live.take", eventId: event.id, setId },
      dismissError: () => {},
    }));
    expect(withFailure(next.id)).toContain(">Retry going live</button>");
    expect(withFailure(next.id)).not.toContain("Ready to broadcast");
    expect(withFailure("other")).toContain(">Go live</button>");
    expect(withFailure("other")).toContain("Ready to broadcast");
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
    expect(html).toContain("Ready to broadcast");
    expect(renderDashboard(configured)).toContain("Auto-live takes it on air after a 10-second countdown.");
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
    expect(html.match(/Applies live/g)).toHaveLength(1);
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

  it("shows automatic failures as an explicit dismissible alert", () => {
    const html = render({ ...scene(), autoTake: { status: "error", message: "Auto-live failed." } });
    expect(html).toContain('role="alert">Auto-live failed.');
    expect(html).toContain("Dismiss auto-live error");
  });
});
