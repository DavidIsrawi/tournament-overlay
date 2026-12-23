import { describe, expect, it } from "vitest";
import {
  PROTOCOL_VERSION,
  deriveOverlayView,
  presentationStateSchema,
  type ServerState,
} from "../shared/contracts.ts";
import { StateHub } from "./state-hub.ts";
import { APP_VERSION } from "../shared/app-info.ts";

function makeState(revision: number): ServerState {
  const connection = {
    status: "idle" as const,
    message: null,
    lastUpdatedAt: null,
    nextPollAt: null,
    failureCount: 0,
    failure: null,
  };
  return {
    appVersion: APP_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    revision,
    startedAt: "2026-08-19T00:00:00.000Z",
    providers: [],
    operator: {
      providerId: "startgg",
      eventInput: "genesis-9/event/melee-singles",
      selectedPhaseGroupId: null,
      selectedSetId: null,
      liveSelection: null,
      previousLiveSelection: null,
      autoTakeEnabled: false,
      presentation: presentationStateSchema.parse({ sideOrder: "normal" }),
    },
    connection,
    liveConnection: connection,
    event: null,
    autoTake: null,
    overlay: deriveOverlayView(
      revision,
      null,
      null,
      presentationStateSchema.parse({ sideOrder: "normal" }),
      "idle",
    ),
  };
}

describe("StateHub", () => {
  it("sends an initial snapshot and all later revisions to subscribers", () => {
    const revisions: number[] = [];
    const hub = new StateHub(makeState(0));
    const unsubscribe = hub.subscribe((state) => {
      revisions.push(state.revision);
    });

    hub.publish(makeState(1));
    unsubscribe();
    hub.publish(makeState(2));

    expect(revisions).toEqual([0, 1]);
  });
});
