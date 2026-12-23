import { describe, expect, it } from "vitest";
import { fixtureEvent } from "../server/fixtures.test-support.ts";
import { IDLE_CONNECTION } from "../server/provider-recovery.ts";
import { CommandTracker } from "./command-tracker.ts";
import {
  deriveOverlayView,
  type AutoTakeState,
  type BracketAction,
  type BracketConnectionState,
  operatorStateSchema,
} from "./contracts.ts";

const operator = operatorStateSchema.parse({
  providerId: "startgg", eventInput: "", selectedPhaseGroupId: null, selectedSetId: null, presentation: { sideOrder: "normal" },
});
const take = { type: "live.take", eventId: "event", setId: "set" } as const;

function snapshot({ connection = {}, eventId = null, onAir = null, visible = true, autoTake = null }: {
  readonly connection?: Partial<BracketConnectionState>;
  readonly eventId?: string | null;
  readonly onAir?: string | null;
  readonly visible?: boolean;
  readonly autoTake?: AutoTakeState | null;
}): Parameters<CommandTracker["reconcile"]>[0] {
  const presentation = { ...operator.presentation, overlayVisible: visible };
  return {
    connection: { ...IDLE_CONNECTION, ...connection },
    event: eventId === null ? null : fixtureEvent(eventId),
    operator: { ...operator, presentation },
    overlay: { ...deriveOverlayView(1, null, null, presentation, "fresh"), setId: onAir },
    autoTake,
  };
}

function timedOut(action: BracketAction, second: number): ReturnType<typeof snapshot> {
  const failure = { action, retryable: true, failedAt: `2026-12-22T12:00:0${String(second)}.000Z` };
  return snapshot({ connection: { status: "stale", message: "Timed out", failure }, eventId: "current" });
}

function countdown(setId: string): AutoTakeState {
  return { status: "countdown", eventId: "event", setId, takeAt: "2026-12-22T12:00:00.000Z" };
}

function failedTake(code?: string): CommandTracker {
  const tracker = new CommandTracker();
  tracker.begin("take", take);
  tracker.fail("take", "Cannot load the next set", code);
  return tracker;
}

describe("CommandTracker", () => {
  it("tracks pending commands until their own completion and ignores unknown acknowledgments", () => {
    const tracker = new CommandTracker();
    tracker.begin("swap", { type: "presentation.swap" });
    tracker.begin("refresh", { type: "refresh" });
    tracker.acknowledge("unknown");
    tracker.acknowledge("swap");
    expect(tracker.pending).toEqual([{ commandId: "refresh", type: "refresh" }]);
  });

  it("prevents repeated non-idempotent actions but allows superseding phase selection", () => {
    const tracker = new CommandTracker();
    expect(tracker.begin("swap", { type: "presentation.swap" })).toBe(true);
    expect(tracker.begin("swap-again", { type: "presentation.swap" })).toBe(false);
    expect(tracker.begin("phase-1", { type: "phase.select", phaseGroupId: "one" })).toBe(true);
    expect(tracker.begin("phase-2", { type: "phase.select", phaseGroupId: "two" })).toBe(true);
  });

  it("does not clear a failure when an unrelated command completes", () => {
    const tracker = new CommandTracker();
    tracker.begin("refresh", { type: "refresh" });
    tracker.begin("swap", { type: "presentation.swap" });
    tracker.fail("refresh", "Provider offline");
    tracker.acknowledge("swap");
    expect(tracker.error?.message).toBe("Provider offline");
    tracker.begin("retry", { type: "refresh" });
    tracker.acknowledge("retry");
    expect(tracker.error).toBeNull();
    expect(tracker.pending).toEqual([]);
  });

  it("clears pending actions on disconnect without replaying or falsely confirming them", () => {
    const tracker = new CommandTracker();
    tracker.begin("swap", { type: "presentation.swap" });
    tracker.disconnect();
    expect(tracker.pending).toEqual([]);
    expect(tracker.error?.code).toBe("connection_lost");
    tracker.acknowledge("swap");
    expect(tracker.error?.code).toBe("connection_lost");
    tracker.dismissError();
    expect(tracker.error).toBeNull();
  });

  it("clears a recovered bracket failure but not an unrelated live action failure", () => {
    const tracker = new CommandTracker();
    tracker.begin("refresh", { type: "refresh" });
    tracker.fail("refresh", "Offline");
    tracker.reconcile(snapshot({ connection: { status: "stale" } }));
    expect(tracker.error?.message).toBe("Offline");
    tracker.reconcile(snapshot({ connection: { status: "fresh" } }));
    expect(tracker.error).toBeNull();
    const failed = failedTake();
    failed.reconcile(snapshot({ connection: { status: "fresh" } }));
    expect(failed.error).toEqual({ code: "command_failed", message: "Cannot load the next set", command: take });
  });

  it.each([
    ["goes on air", { onAir: "set" }, true],
    ["starts an auto-live countdown", { autoTake: countdown("set") }, true],
    ["is still hidden", { onAir: "set", visible: false }, false],
    ["isn't the one on air", { onAir: "other" }, false],
    ["isn't the one counting down", { autoTake: countdown("other") }, false],
  ])("resolves a failed Go live only when its set recovers: %s", (_case, state, resolved) => {
    const tracker = failedTake();
    tracker.reconcile(snapshot(state));
    expect(tracker.error === null).toBe(resolved);
  });

  it("keeps a failed save after its set goes on air", () => {
    const tracker = failedTake("persistence_failed");
    tracker.reconcile(snapshot({ onAir: "set" }));
    expect(tracker.error?.code).toBe("persistence_failed");
  });

  it("drops a failed Go live once another set is chosen, but not one that fails afterwards", () => {
    const select = { type: "set.select", setId: "other" } as const;
    const seen = failedTake();
    seen.begin("select", select);
    expect(seen.error).toBeNull();

    const late = new CommandTracker();
    late.begin("take", take);
    late.begin("select", select);
    late.fail("take", "Timed out");
    late.acknowledge("select");
    expect(late.error?.message).toBe("Timed out");
  });

  it("leaves a failure the connection already reports to that notice, even while it retries", () => {
    const tracker = new CommandTracker();
    tracker.begin("refresh", { type: "refresh" });
    tracker.reconcile(timedOut("refresh_bracket", 1));
    tracker.fail("refresh", "Timed out");
    expect(tracker.error).toBeNull();
    expect(tracker.pending).toEqual([]);
    tracker.reconcile(snapshot({ connection: { status: "loading", message: "Loading…" } }));
    expect(tracker.error).toBeNull();
  });

  it("keeps a failed event change while the current event refreshes, until another event loads", () => {
    const tracker = new CommandTracker();
    tracker.reconcile(snapshot({ connection: { status: "fresh" }, eventId: "current" }));
    tracker.begin("load", { type: "event.load", providerId: "startgg", input: "typo" });
    tracker.fail("load", "Use a full event slug.");
    tracker.reconcile(snapshot({ connection: { status: "fresh" }, eventId: "current" }));
    expect(tracker.error?.message).toBe("Use a full event slug.");
    tracker.reconcile(snapshot({ connection: { status: "fresh" }, eventId: "next" }));
    expect(tracker.error).toBeNull();
  });

  it.each(["load_bracket", "refresh_bracket"] as const)(
    "tells a failed event change from the current event's earlier %s failure with the same text", (action) => {
      const change = { type: "event.load", providerId: "startgg", input: "next" } as const;
      const kept = new CommandTracker();
      kept.reconcile(timedOut(action, 1));
      kept.begin("load", change);
      kept.reconcile(snapshot({ connection: { status: "loading", message: "Loading…" }, eventId: "current" }));
      kept.reconcile(timedOut(action, 1));
      kept.fail("load", "Timed out");
      expect(kept.error?.command).toEqual(change);

      // Reloading the same event keeps its ID, but its pool failing again is a new failure.
      const reloaded = new CommandTracker();
      reloaded.reconcile(timedOut(action, 1));
      reloaded.begin("load", change);
      reloaded.reconcile(timedOut(action, 2));
      reloaded.fail("load", "Timed out");
      expect(reloaded.error).toBeNull();
    },
  );

  it("reports unreadable settings once, however many commands they block", () => {
    const tracker = new CommandTracker();
    tracker.reconcile(timedOut("restore_settings", 1));
    tracker.begin("swap", { type: "presentation.swap" });
    tracker.fail("swap", "Timed out");
    expect(tracker.error).toBeNull();
  });

  it("reports a failed Go live even when the bracket failed for the same reason", () => {
    const tracker = new CommandTracker();
    tracker.begin("take", take);
    tracker.reconcile(timedOut("refresh_bracket", 1));
    tracker.fail("take", "Timed out");
    expect(tracker.error?.command).toEqual(take);
  });

  it("clears a failed first load once a retry brings the event in", () => {
    const tracker = new CommandTracker();
    tracker.reconcile(snapshot({}));
    tracker.begin("load", { type: "event.load", providerId: "startgg", input: "event-1" });
    tracker.fail("load", "Offline");
    tracker.reconcile(snapshot({ connection: { status: "fresh" }, eventId: "event-1" }));
    expect(tracker.error).toBeNull();
  });
});
