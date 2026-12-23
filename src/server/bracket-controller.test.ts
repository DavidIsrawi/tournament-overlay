import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError, ProviderRegistry, type TournamentDataProvider } from "../providers/index.ts";
import type { NormalizedEvent, NormalizedSet } from "../shared/contracts.ts";
import { BracketController, type BracketStateAccess } from "./bracket-controller.ts";
import { fixtureEvent, fixtureProvider, fixtureSet } from "./fixtures.test-support.ts";
import { IDLE_CONNECTION } from "./provider-recovery.ts";

const controllers: BracketController[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-07T12:00:00Z"));
});

afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.close());
  vi.useRealTimers();
});

function create(provider: TournamentDataProvider = fixtureProvider()) {
  let state: ReturnType<BracketStateAccess["get"]> = {
    selection: { providerId: "startgg", eventInput: "", selectedPhaseGroupId: null, selectedSetId: null },
    event: null,
    connection: IDLE_CONNECTION,
  };
  const save = vi.fn(() => Promise.resolve());
  const publish = vi.fn((patch: Parameters<BracketStateAccess["publish"]>[0]) => {
    state = { ...state, ...patch };
  });
  const controller = new BracketController(
    new ProviderRegistry([provider]),
    { get: () => state, publish, save },
    1_000,
    10_000,
  );
  controllers.push(controller);
  return { controller, save, publish, get state() { return state; } };
}

async function load(controller: BracketController): Promise<void> {
  await controller.loadEvent("startgg", fixtureEvent().slug, false);
}

describe("bracket request ownership", () => {
  it("keeps cached pages visible without loading notices and reports refresh failures", async () => {
    const provider = fixtureProvider();
    const groups = vi.fn(provider.loadPhaseGroupSets.bind(provider));
    const context = create({ ...provider, loadPhaseGroupSets: groups });
    await load(context.controller);
    const initial = context.state;
    context.publish.mockClear();
    const pending = Promise.withResolvers<readonly NormalizedSet[]>();
    groups.mockImplementationOnce((_id, _name, options) => {
      options?.onProgress?.({ loadedPages: 1, totalPages: 2, sets: [] });
      return pending.promise;
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(context.publish).not.toHaveBeenCalled();
    expect(context.state).toBe(initial);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      pending.reject(new Error("Offline"));
      await vi.advanceTimersByTimeAsync(0);
      expect(context.state.connection.status).toBe("stale");
      expect(context.state.connection.message).toContain("Offline");
      expect(context.state.event).toBe(initial.event);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(context.state.connection.status).toBe("fresh");
    } finally {
      warn.mockRestore();
    }
  });

  it.each(["phase", "set", "event", "close"] as const)(
    "does not let a cached cross-phase selection overwrite a newer %s operation after saving",
    async (action) => {
      const context = create();
      const { controller, save } = context;
      await load(controller);
      await controller.selectPhaseGroup("group-2");
      const writing = Promise.withResolvers<void>();
      save.mockImplementationOnce(() => writing.promise);
      const selecting = controller.selectSet("group-1-b");
      const cancelled = expect(selecting).rejects.toMatchObject({ name: "AbortError" });

      if (action === "phase") {
        await controller.selectPhaseGroup("group-2");
      } else if (action === "set") {
        await controller.selectSet("group-1-a");
      } else if (action === "event") {
        await controller.loadEvent("startgg", fixtureEvent("event-2").slug, false);
      } else {
        controller.close();
      }
      const latest = context.state;
      const writes = save.mock.calls.length;
      writing.resolve();
      await cancelled;
      expect(context.state).toBe(latest);
      expect(save).toHaveBeenCalledTimes(writes);
    },
  );

  it("does not request uncached sets after the selection is cancelled during persistence", async () => {
    const provider = fixtureProvider();
    const groups = vi.fn(provider.loadPhaseGroupSets.bind(provider));
    const { controller, save } = create({ ...provider, loadPhaseGroupSets: groups });
    await load(controller);
    const writing = Promise.withResolvers<void>();
    save.mockImplementationOnce(() => writing.promise);
    const pending = controller.selectPhaseGroup("group-2");
    const cancelled = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    controller.invalidate();
    writing.resolve();
    await cancelled;
    expect(groups).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(groups).toHaveBeenCalledTimes(1);
  });

  it("ignores late progress and results after invalidation even if a provider ignores abort", async () => {
    const provider = fixtureProvider();
    const loading = Promise.withResolvers<readonly NormalizedSet[]>();
    let options: Parameters<TournamentDataProvider["loadPhaseGroupSets"]>[2];
    const context = create({
      ...provider,
      loadPhaseGroupSets: (_id, _name, requestOptions) => {
        options = requestOptions;
        return loading.promise;
      },
    });
    const pending = load(context.controller);
    const cancelled = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    context.controller.invalidate();
    const latest = context.state;
    options?.onProgress?.({ loadedPages: 1, totalPages: 1, sets: [fixtureSet("obsolete")] });
    loading.resolve([fixtureSet("obsolete")]);
    await cancelled;
    expect(options?.signal?.aborted).toBe(true);
    expect(context.state).toBe(latest);
    expect(context.save).not.toHaveBeenCalled();
  });

  it("lets preview selection coexist with an in-flight partial bracket load", async () => {
    const provider = fixtureProvider();
    const loading = Promise.withResolvers<readonly NormalizedSet[]>();
    let signal: AbortSignal | undefined;
    const context = create({
      ...provider,
      loadPhaseGroupSets: (_id, _name, options) => {
        signal = options?.signal;
        options?.onProgress?.({ loadedPages: 1, totalPages: 2, sets: [fixtureSet("partial")] });
        return loading.promise;
      },
    });
    const pending = load(context.controller);
    await vi.advanceTimersByTimeAsync(0);
    await context.controller.selectSet("partial");
    expect(signal?.aborted).toBe(false);
    expect(context.state.connection.status).toBe("loading");
    loading.resolve([fixtureSet("partial"), fixtureSet("remaining")]);
    await pending;
    expect(context.state.selection.selectedSetId).toBe("partial");
    expect(context.state.event?.phaseGroups[0]?.sets).toHaveLength(2);
    expect(context.state.connection.status).toBe("fresh");
  });

  it("rejects a set removed by its phase reload instead of persisting a dangling selection", async () => {
    const provider = fixtureProvider();
    const groups = vi.fn(provider.loadPhaseGroupSets.bind(provider));
    const context = create({ ...provider, loadPhaseGroupSets: groups });
    await load(context.controller);
    await context.controller.selectPhaseGroup("group-2");
    vi.setSystemTime(new Date("2026-09-07T12:01:00Z"));
    groups.mockResolvedValueOnce([fixtureSet("group-1-a")]);
    await expect(context.controller.selectSet("group-1-b")).rejects.toMatchObject({ code: "set_not_found" });
    expect(context.state.selection.selectedSetId).toBe("group-1-a");
  });
});

describe("changing events", () => {
  function changeable() {
    const provider = fixtureProvider();
    const events = vi.fn(provider.loadEvent.bind(provider));
    const groups = vi.fn(provider.loadPhaseGroupSets.bind(provider));
    return { events, groups, context: create({ ...provider, loadEvent: events, loadPhaseGroupSets: groups }) };
  }

  it("keeps the bracket, selection and saved input until the new event is found", async () => {
    const provider = fixtureProvider();
    const found = Promise.withResolvers<NormalizedEvent>();
    const context = create({
      ...provider,
      loadEvent: (input) => input === "next" ? found.promise : provider.loadEvent(input),
    });
    await load(context.controller);
    await context.controller.selectSet("group-1-b");
    const before = context.state;
    const change = context.controller.loadEvent("startgg", "next", false);
    expect(context.state.event).toBe(before.event);
    expect(context.state.selection).toEqual(before.selection);
    expect(context.state.connection).toMatchObject({ status: "loading", message: "Loading event\u2026" });
    found.resolve(fixtureEvent("event-2"));
    await change;
    expect(context.state.event?.id).toBe("event-2");
    expect(context.state.selection).toEqual({
      providerId: "startgg",
      eventInput: fixtureEvent("event-2").slug,
      selectedPhaseGroupId: "group-1",
      selectedSetId: "group-1-a",
    });
  });

  it.each([
    ["an invalid input", new ProviderError("invalid_event", "Use a full event slug")],
    ["a timeout", new ProviderError("request_timeout", "StartGG did not respond")],
  ])("restores and keeps refreshing the bracket after %s, without retrying the change", async (_name, error) => {
    const { events, groups, context } = changeable();
    const { controller } = context;
    await load(controller);
    await controller.selectSet("group-1-b");
    const before = context.state;
    events.mockRejectedValueOnce(error);
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(controller.loadEvent("startgg", "typo", false)).rejects.toBe(error);
    expect(context.state).toEqual(before);

    await vi.advanceTimersByTimeAsync(5_999);
    expect(groups).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(groups).toHaveBeenCalledTimes(2);
    expect(context.state.connection.status).toBe("fresh");
    expect(context.state.selection.selectedSetId).toBe("group-1-b");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(events).toHaveBeenCalledTimes(2);
  });

  it("resumes a pool load that a failed change interrupted", async () => {
    const { events, groups, context } = changeable();
    const { controller } = context;
    await load(controller);
    groups.mockImplementationOnce((_id, _name, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(new DOMException("Superseded", "AbortError")));
    }));
    const interrupted = expect(controller.selectPhaseGroup("group-2")).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    events.mockRejectedValueOnce(new ProviderError("invalid_event", "Use a full event slug"));
    await expect(controller.loadEvent("startgg", "typo", false)).rejects.toMatchObject({ code: "invalid_event" });
    await interrupted;
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toHaveBeenLastCalledWith(fixtureEvent().slug, expect.anything());
    expect(context.state.connection.status).toBe("fresh");
    expect(context.state.selection).toMatchObject({ selectedPhaseGroupId: "group-2", selectedSetId: "group-2-a" });
  });

  it("still retries the first event automatically", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { events, context } = changeable();
    events.mockRejectedValueOnce(new Error("Offline"));
    await expect(load(context.controller)).rejects.toThrow("Offline");
    expect(context.state.connection.status).toBe("error");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(events).toHaveBeenCalledTimes(2);
    expect(context.state.connection.status).toBe("fresh");
    warn.mockRestore();
  });
});
