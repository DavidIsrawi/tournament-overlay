import {
  PROTOCOL_VERSION,
  deriveOverlayView,
  findSet,
  type ClientCommand,
  type NormalizedEvent,
  type NormalizedSet,
  type LiveSelection,
  type AutoTakeState,
  type OperatorState,
  type PresentationState,
  type ProviderId,
  type ServerState,
} from "../shared/contracts.ts";
import {
  ProviderError,
  type ProviderRegistry,
  type TournamentDataProvider,
} from "../providers/index.ts";
import type { AtomicOperatorStateStore } from "./persistence.ts";
import { StateHub, type StateListener } from "./state-hub.ts";
import { LiveScene } from "./live-scene.ts";
import { canRetry, IDLE_CONNECTION, requestMessage, retryDelay } from "./provider-recovery.ts";
import { BracketController, BRACKET_REFRESH_INTERVAL_MS } from "./bracket-controller.ts";
import { replaceBracketSet } from "./bracket-data.ts";
import { OperationQueue } from "./operation-queue.ts";
import { APP_VERSION } from "../shared/app-info.ts";
import { DEFAULT_OVERLAY_METADATA_FIELDS } from "../shared/overlay-metadata.ts";

export { BRACKET_REFRESH_INTERVAL_MS } from "./bracket-controller.ts";

export const AUTO_TAKE_DELAY_MS = 10_000;
const PREVIEW_INTERVAL_MS = 10_000;

const DEFAULT_OPERATOR_STATE: OperatorState = {
  providerId: "startgg",
  eventInput: "",
  selectedPhaseGroupId: null,
  selectedSetId: null,
  liveSelection: null,
  previousLiveSelection: null,
  autoTakeEnabled: false,
  presentation: {
    sideOrder: "normal",
    overlayTemplateId: "octagon",
    metadataFields: DEFAULT_OVERLAY_METADATA_FIELDS,
    overlayVisible: true,
  },
};

function previewTarget({ event, operator, connection, autoTake }: ServerState): string | null {
  const live = operator.liveSelection;
  // Live polling and the imminent auto-take already fetch these scores.
  if (event === null || connection.status === "stale" || connection.status === "error" ||
      autoTake?.status === "countdown" || autoTake?.status === "taking" ||
      (live?.providerId === event.providerId && live.eventInput === event.slug &&
        live.setId === operator.selectedSetId)) {
    return null;
  }
  return findSet(event, operator.selectedSetId)?.id ?? null;
}

export class TournamentService {
  readonly #hub: StateHub;
  readonly #live: LiveScene;
  readonly #bracket: BracketController;
  #liveEvent: NormalizedEvent | null = null;
  #liveSet: NormalizedSet | null = null;
  readonly #saveQueue = new OperationQueue();
  #operatorReady: Promise<void> = Promise.resolve();
  #restoreError: Error | null = null;
  #closed = false;
  #previewTimer: NodeJS.Timeout | null = null;
  #previewRequest: AbortController | null = null;
  #autoTakeTimer: NodeJS.Timeout | null = null;
  #autoTakeSource: LiveSelection | null = null;
  #waitingForEntrants: { eventId: string; setId: string } | null = null;
  #autoTakeGeneration = 0;
  #manualTakes = 0;

  public constructor(
    private readonly providers: ProviderRegistry,
    private readonly store: AtomicOperatorStateStore,
    pollIntervalMs: number,
    bracketRefreshIntervalMs = BRACKET_REFRESH_INTERVAL_MS,
  ) {
    this.#hub = new StateHub({
      appVersion: APP_VERSION,
      protocolVersion: PROTOCOL_VERSION,
      revision: 0,
      startedAt: new Date().toISOString(),
      providers: providers.list(),
      operator: DEFAULT_OPERATOR_STATE,
      connection: IDLE_CONNECTION,
      liveConnection: IDLE_CONNECTION,
      event: null,
      autoTake: null,
      overlay: deriveOverlayView(
        0,
        null,
        null,
        DEFAULT_OPERATOR_STATE.presentation,
        IDLE_CONNECTION.status,
      ),
    });
    this.#bracket = new BracketController(providers, {
      get: () => {
        const { operator, event, connection } = this.getState();
        const { providerId, eventInput, selectedPhaseGroupId, selectedSetId } = operator;
        return {
          selection: { providerId, eventInput, selectedPhaseGroupId, selectedSetId },
          event,
          connection,
        };
      },
      publish: ({ selection, ...patch }) => {
        this.#commit({
          ...patch,
          ...(selection === undefined ? {} : { operator: { ...this.getState().operator, ...selection } }),
        });
        if (this.#waitingForEntrants !== null && patch.connection !== undefined) {
          const target = this.#waitingForEntrants;
          this.#waitingForEntrants = null;
          if (patch.connection.status === "fresh" && patch.event?.id === target.eventId &&
              target.setId === this.getState().operator.selectedSetId) {
            this.#queueAutoTake();
          }
        }
      },
      save: () => this.#saveOperator(this.getState().operator),
    }, pollIntervalMs, bracketRefreshIntervalMs);
    this.#live = new LiveScene(providers, pollIntervalMs, (scene) => {
      const previousEvent = this.#liveEvent;
      const previousSet = this.#liveSet;
      this.#liveEvent = scene.event;
      this.#liveSet = scene.set;
      if (scene.taken || scene.connection.status !== "fresh" || scene.set?.state !== "completed") {
        this.#waitingForEntrants = null;
      }
      const current = this.getState();
      const previous = current.operator.liveSelection;
      const changed = scene.taken && scene.selection !== null &&
        (previous === null ||
          previous.providerId !== scene.selection.providerId ||
          (previousEvent === null
            ? previous.eventInput !== scene.selection.eventInput
            : previousEvent.id !== scene.event?.id) ||
          previous.setId !== scene.selection.setId);
      const event = scene.set !== null && current.event !== null &&
        current.event.id === scene.event?.id &&
        current.event.providerId === scene.event?.providerId
        ? replaceBracketSet(current.event, scene.set)
        : current.event;
      this.#commit({
        event,
        operator: {
          ...current.operator,
          liveSelection: scene.selection,
          previousLiveSelection: changed ? previous : current.operator.previousLiveSelection,
          presentation: scene.taken
            ? { ...current.operator.presentation, overlayVisible: true }
            : current.operator.presentation,
        },
        liveConnection: scene.connection,
      });
      if (!scene.taken && scene.connection.status === "fresh" &&
          previousSet !== null && previousSet.state !== "completed" &&
          scene.set?.state === "completed" && previousSet.id === scene.set.id &&
          previousEvent?.id === scene.event?.id &&
          previousEvent?.providerId === scene.event?.providerId) {
        const sameEvent = current.event !== null && current.event.id === scene.event?.id &&
          current.event.providerId === scene.event.providerId;
        this.#queueAutoTake(sameEvent && current.connection.status === "fresh");
        if (sameEvent) {
          this.#bracket.refreshVisibleGroup();
        }
      }
    });
  }

  public getState(): ServerState {
    return this.#hub.get();
  }

  public subscribe(listener: StateListener): () => void {
    return this.#hub.subscribe(listener);
  }

  public replaceProvider(provider: TournamentDataProvider): void {
    if (this.#closed) {
      throw new Error("Tournament service is closed.");
    }
    this.#cancelAutoTake();
    this.#bracket.invalidate();
    this.providers.replace(provider);
    this.#live.refresh();
    const current = this.getState();
    this.#commit({
      providers: this.providers.list(),
      connection: this.#restoreError !== null ? {
        ...current.connection,
        status: "error",
        message: this.#restoreError.message,
      } : {
        status: current.event === null ? "idle" : "stale",
        message: current.event === null
          ? null
          : `${provider.descriptor.name} settings changed. Refresh to verify the current event.`,
        lastUpdatedAt: current.connection.lastUpdatedAt,
        nextPollAt: null,
        failureCount: 0,
        failure: null,
      },
    });
  }

  public initialize(): Promise<void> {
    const restore = this.#restoreOperator();
    this.#operatorReady = restore.then(
      () => undefined,
      (error: unknown) => {
        this.#restoreError = new Error(
          `Saved settings could not be restored. No changes will be accepted. ${requestMessage(error)}`,
          { cause: error },
        );
        this.#commit({
          connection: {
            ...IDLE_CONNECTION,
            status: "error",
            message: this.#restoreError.message,
            failure: { action: "restore_settings", retryable: false, failedAt: new Date().toISOString() },
          },
        });
      },
    );
    return restore.then(async (operator) => {
      if (operator === null || this.#closed) {
        return;
      }
      await Promise.all([
        operator.eventInput.trim().length > 0
          ? this.loadEvent(operator.providerId, operator.eventInput, true)
          : Promise.resolve(),
        operator.liveSelection === null
          ? Promise.resolve()
          : this.#live.restore(operator.liveSelection),
      ]);
    });
  }

  async #restoreOperator(): Promise<OperatorState | null> {
    const persistedOperator = await this.store.load(DEFAULT_OPERATOR_STATE);
    if (this.#closed) {
      return null;
    }
    const operator = this.providers.has(persistedOperator.providerId)
      ? persistedOperator
      : {
          ...persistedOperator,
          providerId: DEFAULT_OPERATOR_STATE.providerId,
          eventInput: "",
          selectedPhaseGroupId: null,
          selectedSetId: null,
        };
    this.#commit({ operator });
    if (operator !== persistedOperator) {
      await this.store.save(operator);
    }
    return operator;
  }

  public dispatch(command: ClientCommand): Promise<void> {
    if (this.#closed) {
      return Promise.reject(new Error("Tournament service is closed."));
    }
    return this.#operatorReady.then(() => {
      if (this.#restoreError !== null) {
        throw this.#restoreError;
      }
      return this.#dispatchCommand(command);
    });
  }

  async #dispatchCommand(command: ClientCommand): Promise<void> {
    if (this.#closed) {
      throw new Error("Tournament service is closed.");
    }
    if (command.type === "event.load" || command.type === "phase.select" ||
        command.type === "set.select" || command.type === "live.take" ||
        command.type === "live.restore" || command.type === "live.auto.cancel" ||
        command.type === "live.auto.settings" || command.type === "refresh" ||
        (command.type === "overlay.visibility" && !command.visible)) {
      this.#cancelAutoTake();
    }
    switch (command.type) {
      case "event.load":
        await this.loadEvent(command.providerId, command.input, false);
        break;
      case "phase.select":
        await this.#bracket.selectPhaseGroup(command.phaseGroupId);
        break;
      case "set.select":
        await this.#bracket.selectSet(command.setId);
        break;
      case "live.take": {
        const event = this.getState().event;
        if (event === null || event.id !== command.eventId || findSet(event, command.setId) === null) {
          throw new ProviderError("set_not_found", "The preview set is no longer available. Select it again.");
        }
        await this.#takeManually(() => this.#live.take(event, command.setId));
        break;
      }
      case "live.restore": {
        const selection = this.getState().operator.previousLiveSelection;
        if (selection === null) {
          throw new ProviderError("set_not_found", "There is no previous on-air set to restore.");
        }
        await this.#takeManually(() => this.#live.takeSelection(selection));
        break;
      }
      case "live.auto.settings": {
        const operator = { ...this.getState().operator, autoTakeEnabled: command.enabled };
        this.#commit({ operator });
        await this.#saveOperator(operator);
        break;
      }
      case "live.auto.cancel":
        break;
      case "overlay.visibility":
        if (command.visible) {
          if (this.#liveSet === null || this.getState().operator.liveSelection === null) {
            throw new ProviderError("set_not_found", "Go live with a set before showing the overlay.");
          }
        } else {
          this.#live.cancelTake();
        }
        await this.#updatePresentation({ overlayVisible: command.visible });
        break;
      case "presentation.metadata":
        await this.#updatePresentation({ metadataFields: command.fields });
        break;
      case "presentation.swap":
        await this.#updatePresentation({
          sideOrder: this.getState().operator.presentation.sideOrder === "normal" ? "swapped" : "normal",
        });
        break;
      case "presentation.clear":
        await this.#updatePresentation({ sideOrder: "normal" });
        break;
      case "overlay.select":
        await this.#updatePresentation({ overlayTemplateId: command.templateId });
        break;
      case "refresh":
        this.#live.refresh();
        await this.loadEvent(
          this.getState().operator.providerId,
          this.getState().operator.eventInput,
          true,
        );
        break;
    }
  }

  public close(): void {
    if (this.#closed) {
      return;
    }
    this.#closed = true;
    this.#cancelPreview();
    this.#resetAutoTake();
    this.#bracket.close();
    this.#live.close();
  }

  public loadEvent(providerId: ProviderId, input: string, preserveSelection: boolean): Promise<void> {
    if (this.#closed) {
      return Promise.reject(new Error("Tournament service is closed."));
    }
    return this.#bracket.loadEvent(providerId, input, preserveSelection);
  }

  async #takeManually(take: () => Promise<void>): Promise<void> {
    this.#manualTakes += 1;
    try {
      await take();
      await this.#saveOperator(this.getState().operator);
    } finally {
      this.#manualTakes -= 1;
    }
  }

  #cancelPreview(): void {
    if (this.#previewTimer !== null) {
      clearTimeout(this.#previewTimer);
      this.#previewTimer = null;
    }
    this.#previewRequest?.abort();
    this.#previewRequest = null;
  }

  #schedulePreview(failures = 0): void {
    const delay = retryDelay(PREVIEW_INTERVAL_MS, failures);
    this.#previewTimer = setTimeout(() => {
      this.#previewTimer = null;
      void this.#pollPreview(failures);
    }, delay);
  }

  async #pollPreview(failures: number): Promise<void> {
    const { event, operator } = this.getState();
    const preview = findSet(event, operator.selectedSetId);
    if (event === null || preview === null) return;
    const controller = new AbortController();
    this.#previewRequest = controller;
    try {
      const set = await this.providers.get(event.providerId).loadSet(preview.id, event, {
        signal: controller.signal,
        priority: "preview",
      });
      if (controller.signal.aborted) return;
      if (set.id !== preview.id || set.phaseGroupId !== preview.phaseGroupId) {
        throw new ProviderError("invalid_response", `${this.providers.get(event.providerId).descriptor.name} returned a different set.`);
      }
      const current = this.getState().event;
      // A bracket refresh may have replaced this set while the request was pending.
      if (current !== null && findSet(current, preview.id) === preview) {
        this.#commit({ event: replaceBracketSet(current, set) });
      }
      if (!controller.signal.aborted) this.#schedulePreview();
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Preview refresh failed:", requestMessage(error));
      if (canRetry(error)) this.#schedulePreview(failures + 1);
    } finally {
      if (this.#previewRequest === controller) this.#previewRequest = null;
    }
  }

  #queueAutoTake(recheckAfterRefresh = false): void {
    const state = this.getState();
    if (this.#manualTakes > 0 || !state.operator.autoTakeEnabled || state.event === null ||
        !state.operator.presentation.overlayVisible || state.operator.selectedSetId === null ||
        state.operator.liveSelection === null) {
      return;
    }
    const target = findSet(state.event, state.operator.selectedSetId);
    if (target === null || target.state === "completed") return;
    if (target.entrants.includes(null)) {
      if (recheckAfterRefresh && target.id !== state.operator.liveSelection.setId) {
        this.#waitingForEntrants = { eventId: state.event.id, setId: target.id };
      }
      return;
    }
    this.#autoTakeSource = state.operator.liveSelection;
    const queued: AutoTakeState = {
      status: "countdown",
      eventId: state.event.id,
      setId: state.operator.selectedSetId,
      takeAt: new Date(Date.now() + AUTO_TAKE_DELAY_MS).toISOString(),
    };
    this.#commit({ autoTake: queued });
    if (this.getState().autoTake === queued) {
      this.#autoTakeTimer = setTimeout(() => {
        this.#autoTakeTimer = null;
        void this.#takeAutomatically();
      }, AUTO_TAKE_DELAY_MS);
    }
  }

  #validAutoTake(
    queued: Exclude<AutoTakeState, { status: "error" }>,
    operator: OperatorState,
    event: NormalizedEvent | null,
    liveStatus: ServerState["liveConnection"]["status"],
  ): boolean {
    const target = findSet(event, queued.setId);
    const source = this.#autoTakeSource;
    const live = operator.liveSelection;
    return operator.autoTakeEnabled && operator.presentation.overlayVisible &&
      event?.id === queued.eventId && operator.selectedSetId === queued.setId &&
      target !== null && target.state !== "completed" &&
      target.entrants.every((slot) => slot !== null) && liveStatus === "fresh" &&
      (this.#autoTakeAccepted(queued) ||
        (source !== null && live !== null && this.#liveSet?.state === "completed" &&
          source.providerId === live.providerId && source.eventInput === live.eventInput &&
          source.phaseGroupId === live.phaseGroupId && source.setId === live.setId &&
          (event.providerId !== live.providerId || event.slug !== live.eventInput ||
            queued.setId !== live.setId)));
  }

  #autoTakeAccepted(queued: AutoTakeState | null): boolean {
    // A successful take publishes its new scene before the settings save settles.
    return queued?.status === "taking" && this.#liveEvent?.id === queued.eventId &&
      this.#liveSet?.id === queued.setId;
  }

  #resetAutoTake(): void {
    if (this.#autoTakeTimer !== null) {
      clearTimeout(this.#autoTakeTimer);
      this.#autoTakeTimer = null;
    }
    const queued = this.getState().autoTake;
    if (queued?.status === "taking" && !this.#autoTakeAccepted(queued)) {
      this.#live.cancelTake();
    }
    this.#autoTakeSource = null;
    this.#autoTakeGeneration += 1;
  }

  #cancelAutoTake(): void {
    this.#waitingForEntrants = null;
    if (this.getState().autoTake !== null) {
      this.#resetAutoTake();
      this.#commit({ autoTake: null });
    }
  }

  async #takeAutomatically(): Promise<void> {
    const { autoTake, event } = this.getState();
    if (this.#closed || autoTake?.status !== "countdown" || event === null) {
      return;
    }
    const generation = this.#autoTakeGeneration;
    this.#commit({ autoTake: { ...autoTake, status: "taking" } });
    if (generation !== this.#autoTakeGeneration) {
      return;
    }
    let sceneAccepted = false;
    try {
      await this.#live.take(event, autoTake.setId, { unfinishedOnly: true });
      sceneAccepted = true;
      await this.#saveOperator(this.getState().operator);
      if (generation === this.#autoTakeGeneration) {
        this.#resetAutoTake();
        this.#commit({ autoTake: null });
      }
    } catch (error) {
      if (generation !== this.#autoTakeGeneration &&
          error instanceof Error && error.name === "AbortError") {
        return;
      }
      console.warn("Auto-live failed:", requestMessage(error));
      // Cancelling the transition cannot discard a published scene's save failure.
      if (!this.#closed && (generation === this.#autoTakeGeneration || sceneAccepted)) {
        this.#resetAutoTake();
        this.#commit({
          autoTake: {
            status: "error",
            code: error instanceof ProviderError ? error.code : "command_failed",
            message: requestMessage(error),
          },
        });
      }
    }
  }

  async #updatePresentation(patch: Partial<PresentationState>): Promise<void> {
    const state = this.getState();
    const operator: OperatorState = {
      ...state.operator,
      presentation: { ...state.operator.presentation, ...patch },
    };
    this.#commit({ operator });
    await this.#saveOperator(operator);
  }

  #commit(
    patch: Partial<Pick<ServerState, "providers" | "operator" | "connection" | "liveConnection" | "event" | "autoTake">>,
  ): void {
    const current = this.getState();
    const revision = current.revision + 1;
    const operator = patch.operator ?? current.operator;
    const connection = patch.connection ?? current.connection;
    const event = patch.event === undefined ? current.event : patch.event;
    let autoTake = patch.autoTake === undefined ? current.autoTake : patch.autoTake;
    if (autoTake !== null && autoTake.status !== "error" &&
        !this.#validAutoTake(autoTake, operator, event, (patch.liveConnection ?? current.liveConnection).status)) {
      this.#resetAutoTake();
      autoTake = null;
    }
    this.#hub.publish({
      ...current,
      ...patch,
      revision,
      operator,
      connection,
      event,
      autoTake,
      overlay: deriveOverlayView(
        revision,
        this.#liveEvent,
        this.#liveSet,
        operator.presentation,
        (patch.liveConnection ?? current.liveConnection).status,
      ),
    });
    const next = this.getState();
    const before = previewTarget(current);
    const after = previewTarget(next);
    if (before !== after || current.event?.id !== next.event?.id ||
        current.event?.providerId !== next.event?.providerId) {
      this.#cancelPreview();
      if (!this.#closed && after !== null) this.#schedulePreview();
    }
  }

  #saveOperator(operator: OperatorState): Promise<void> {
    return this.#saveQueue
      .run(() => this.store.save(operator))
      .catch((error: unknown) => {
        throw new ProviderError(
          "persistence_failed",
          "The change was applied, but could not be saved locally. Check the state file location and permissions.",
          { cause: error },
        );
      });
  }
}
