import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderRegistry } from "../providers/index.ts";
import { MemoryOperatorStore, fixtureProvider } from "../server/fixtures.test-support.ts";
import { TournamentService } from "../server/service.ts";
import type {
  BracketAction,
  BracketConnectionState,
  ConnectionState,
  NormalizedSet,
  NormalizedSetState,
} from "../shared/contracts.ts";
import {
  bracketCountLabel,
  buildVisibleRounds,
  connectionNotice,
  readDismissedUpdate,
  retryCommand,
  saveDismissedUpdate,
} from "./helpers.ts";

function set(
  identifier: string,
  roundName: string,
  roundOrder: number,
  state: NormalizedSetState,
  leftName: string,
  rightName: string,
): NormalizedSet {
  const entrant = (id: string, name: string) => ({
    id,
    name,
    prefix: null,
    seed: null,
    pronouns: null,
    social: null,
    location: null,
  });

  return {
    id: identifier,
    identifier,
    phaseGroupId: "group-1",
    phaseName: "Top 8",
    round: { name: roundName, order: roundOrder },
    state,
    winnerId: null,
    entrants: [
      { entrant: entrant(`${identifier}-left`, leftName), score: null },
      { entrant: entrant(`${identifier}-right`, rightName), score: null },
    ],
  };
}

function connection(
  status: ConnectionState["status"],
  message: string | null,
): BracketConnectionState {
  return {
    status,
    message,
    lastUpdatedAt: null,
    nextPollAt: null,
    failureCount: 0,
    failure: null,
  };
}

describe("buildVisibleRounds", () => {
  const sets = [
    set("B1", "Grand Final", 2, "completed", "Ada", "Grace"),
    set("A1", "Winners Final", 1, "pending", "Linus", "Margaret"),
    set("A2", "Winners Final", 1, "active", "Barbara", "Ken"),
  ];

  it("hides completed sets by default and groups sets in round order", () => {
    expect(buildVisibleRounds(sets, "", false)).toEqual([
      {
        name: "Winners Final",
        order: 1,
        sets: [sets[1], sets[2]],
      },
    ]);
  });

  it("searches entrant names without case sensitivity", () => {
    expect(buildVisibleRounds(sets, "grace", true)).toEqual([
      {
        name: "Grand Final",
        order: 2,
        sets: [sets[0]],
      },
    ]);
  });

  it("orders losers rounds by bracket progression rather than signed values", () => {
    const losers = [
      set("L3", "Losers Final", -3, "pending", "Ada", "Grace"),
      set("L1", "Losers Round 1", -1, "active", "Linus", "Margaret"),
      set("L2", "Losers Round 2", -2, "pending", "Barbara", "Ken"),
    ];

    expect(buildVisibleRounds(losers, "", false).map(({ order }) => order)).toEqual([-1, -2, -3]);
  });

  it("keeps ascending winners rounds before progressing losers rounds in mixed brackets", () => {
    const mixed = [
      set("L2", "Losers Final", -2, "pending", "Ada", "Grace"),
      set("W3", "Grand Final", 3, "pending", "Linus", "Margaret"),
      set("L1", "Losers Round 1", -1, "pending", "Barbara", "Ken"),
      set("W1", "Winners Round 1", 1, "pending", "Ada", "Grace"),
      set("W2", "Winners Final", 2, "pending", "Linus", "Margaret"),
      set("R0", "Unassigned Round", 0, "pending", "Barbara", "Ken"),
    ];

    const expected = [0, 1, 2, 3, -1, -2];
    expect(buildVisibleRounds(mixed, "", false).map(({ order }) => order)).toEqual(expected);
    expect(buildVisibleRounds([...mixed].reverse(), "", false).map(({ order }) => order)).toEqual(expected);
  });

  it("breaks equal-order round ties deterministically by name within each bracket", () => {
    const tied = [
      set("WB", "Winners B", 1, "pending", "Ada", "Grace"),
      set("LB", "Losers B", -1, "pending", "Linus", "Margaret"),
      set("LA", "Losers A", -1, "pending", "Barbara", "Ken"),
      set("WA", "Winners A", 1, "pending", "Ada", "Grace"),
    ];

    const expected = ["Winners A", "Winners B", "Losers A", "Losers B"];
    expect(buildVisibleRounds(tied, "", false).map(({ name }) => name)).toEqual(expected);
    expect(buildVisibleRounds([...tied].reverse(), "", false).map(({ name }) => name)).toEqual(expected);
  });

  it("applies the search and adds completed sets when ordering negative and mixed rounds", () => {
    const mixed = [
      set("L3", "Losers Final", -3, "completed", "Ada", "Grace"),
      set("L2", "Losers Round 2", -2, "pending", "Ada", "Grace"),
      set("W2", "Winners Final", 2, "active", "Ada", "Linus"),
      set("L1", "Losers Round 1", -1, "active", "Ada", "Margaret"),
      set("W1", "Winners Round 1", 1, "pending", "Barbara", "Ken"),
      set("L0", "Losers Round 1", -1, "completed", "Ada", "Ken"),
    ];

    expect(buildVisibleRounds(mixed, " ADA ", false).map(({ order }) => order)).toEqual([2, -1, -2]);
    expect(buildVisibleRounds(mixed, " ADA ", true).map(({ order }) => order)).toEqual([2, -1, -2, -3]);
  });
});

describe("bracketCountLabel", () => {
  it("matches the phase tab when every set is visible", () => {
    expect(bracketCountLabel(8, 8, 5)).toBe("8 sets · 5 rounds");
  });

  it("says how many of the sets are visible when some are hidden", () => {
    expect(bracketCountLabel(1, 8, 1)).toBe("1 of 8 sets · 1 round");
  });

  it("uses the singular for one set and one round", () => {
    expect(bracketCountLabel(1, 1, 1)).toBe("1 set · 1 round");
  });
});

describe("connectionNotice", () => {
  it.each([
    ["error", "load_event", "Couldn't load event", "error"],
    ["stale", "load_event", "Couldn't load event", "warning"],
    ["stale", "load_bracket", "Couldn't load bracket", "warning"],
    ["stale", "refresh_bracket", "Couldn't refresh bracket", "warning"],
    ["stale", "save_settings", "Couldn't save settings", "warning"],
  ] as const)("titles a %s connection by what failed: %s", (status, action, title, variant) => {
    expect(connectionNotice({
      ...connection(status, "Request failed"), failure: { action, retryable: true, failedAt: "2026-12-22T12:00:00.000Z" },
    })).toMatchObject({ canRetry: true, message: "Request failed", title, variant });
  });

  it("offers a retry only when the server says one can work", () => {
    const failed = (retryable: boolean) => connectionNotice({
      ...connection("error", "Use an event URL from start.gg."), failure: { action: "load_event", retryable, failedAt: "2026-12-22T12:00:00.000Z" },
    });
    expect(failed(false)?.canRetry).toBe(false);
    expect(failed(true)?.canRetry).toBe(true);
    // A changed token asks for a refresh without anything having failed.
    expect(connectionNotice(connection("stale", "Refresh to verify the event."))?.canRetry).toBe(true);
    expect(connectionNotice(connection("loading", "Loading…"))?.canRetry).toBe(false);
  });
});

describe("retryCommand", () => {
  const service = new TournamentService(new ProviderRegistry([fixtureProvider()]), new MemoryOperatorStore(), 60_000);
  const initial = service.getState();
  service.close();
  const failed = (action: BracketAction) => ({
    ...initial,
    operator: { ...initial.operator, eventInput: "old-event" },
    connection: { ...connection("stale", "Offline"), failure: { action, retryable: true, failedAt: "2026-12-22T12:00:00.000Z" } },
  });

  const field = (input: string) => ({ providerId: "startgg", input });

  it("loads an edited event instead of the one that failed", () => {
    expect(retryCommand(failed("load_event"), field(" new-event "), field("https://start.gg/old-event")))
      .toEqual({ type: "event.load", providerId: "startgg", input: "new-event" });
  });

  it("refreshes an unedited event, even if it was submitted as a URL, or one that is already loaded", () => {
    const url = field("https://start.gg/old-event");
    expect(retryCommand(failed("load_event"), field("old-event"), null)).toEqual({ type: "refresh" });
    expect(retryCommand(failed("load_event"), url, url)).toEqual({ type: "refresh" });
    expect(retryCommand(failed("refresh_bracket"), field("new-event"), null)).toEqual({ type: "refresh" });
  });
});

describe("dismissed update", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("remembers the dismissed version", () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
      },
    });
    expect(readDismissedUpdate()).toBeNull();
    saveDismissedUpdate("1.1.0");
    expect(readDismissedUpdate()).toBe("1.1.0");
  });

  it("keeps working when the browser blocks storage", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("Storage is blocked");
      },
    });
    expect(() => saveDismissedUpdate("1.1.0")).not.toThrow();
    expect(readDismissedUpdate()).toBeNull();
  });
});
