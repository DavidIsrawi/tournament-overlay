import {
  findSet,
  deriveOverlayView,
  type ClientCommand,
  type OverlayView,
  type ServerState,
} from "../../shared/contracts.ts";
import { OVERLAY_TEMPLATES } from "../../shared/overlay-templates.ts";
import {
  OVERLAY_METADATA_FIELDS,
  OVERLAY_METADATA_LABELS,
} from "../../shared/overlay-metadata.ts";
import { failedInPreview, formatTime, goLiveFailure, overlayUrl } from "../helpers.ts";
import type { CommandError, PendingCommand } from "../../shared/command-tracker.ts";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

function PlayerName({ player }: { readonly player: OverlayView["players"][number] }): ReactNode {
  if (!player) return <strong>TBD</strong>;
  // Some tags include sponsor segments in addition to the provider's prefix.
  const prefix = player.prefix?.trim();
  const tag = prefix && !player.displayName.startsWith(`${prefix} | `)
    ? `${prefix} | ${player.displayName}` : player.displayName;
  const delimiter = " | ";
  const separator = tag.lastIndexOf(delimiter);
  if (separator < 0) return <strong>{tag}</strong>;
  const nameStart = separator + delimiter.length;
  return (
    <strong>
      <small>{tag.slice(0, nameStart)}</small>
      {tag.slice(nameStart)}
    </strong>
  );
}

function SceneBoard({
  side,
  view,
  heading,
  children,
}: {
  readonly side: "live" | "preview";
  readonly view: OverlayView;
  readonly heading: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <section className={`scene-${side}`} aria-labelledby={`${side}-title`}>
      <div className="scene__heading">
        <h2 id={`${side}-title`}>{heading}</h2>
        <p className="scene__context" title={`${view.roundName} · ${view.tournamentName} / ${view.eventName}`}>
          {view.roundName && <span>{view.roundName}</span>}
          {view.eventName && <small>{view.eventName}</small>}
        </p>
      </div>
      {view.players.map((player, index) => (
        <div
          className={`scene-player scene-player--${index + 1}`}
          key={index}
        >
          <PlayerName player={player} />
          <b>{player?.score ?? "—"}</b>
        </div>
      ))}
      <div className="scene__freshness">{children}</div>
    </section>
  );
}

export function SceneRail({
  state,
  send,
  connected,
  pendingCommands,
  commandError,
  dismissError,
}: {
  readonly state: ServerState;
  readonly send: (command: ClientCommand) => boolean;
  readonly connected: boolean;
  readonly pendingCommands: readonly PendingCommand[];
  readonly commandError: CommandError | null;
  readonly dismissError: () => void;
}): ReactNode {
  const selectedSet = findSet(state.event, state.operator.selectedSetId);
  const preview = deriveOverlayView(
    state.revision, state.event, selectedSet, state.operator.presentation, state.connection.status,
  );
  const alreadyLive = selectedSet !== null && state.operator.liveSelection?.providerId === state.event?.providerId &&
    state.operator.liveSelection?.eventInput === state.event?.slug &&
    state.overlay.setId === selectedSet?.id;
  const pending = (type: ClientCommand["type"]): boolean =>
    pendingCommands.some((command) => command.type === type);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const countdownAt = state.autoTake?.status === "countdown" ? state.autoTake.takeAt : null;
  useEffect(() => {
    if (countdownAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [countdownAt]);
  const deskRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const desk = deskRef.current;
    if (desk === null) return;
    const update = (): void => {
      document.documentElement.style.setProperty("--broadcast-desk-height", `${desk.offsetHeight}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(desk);
    update();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--broadcast-desk-height");
    };
  }, []);
  const hasLive = state.overlay.setId !== null;
  const visible = state.operator.presentation.overlayVisible;
  const taking = pending("live.take") || state.autoTake?.status === "taking";
  const switching = taking || pending("live.restore");
  const countdownSeconds = countdownAt === null ? null : Math.max(0, Math.ceil((Date.parse(countdownAt) - now) / 1_000));
  const onAir = visible && connected && hasLive && state.overlay.status === "ready";
  const liveLabel = !visible ? "Hidden" : !hasLive ? "No set" :
    !connected ? "Disconnected" : onAir ? "On air" : "Stale";
  const { lastUpdatedAt, status } = state.liveConnection;
  const fresh = connected && status === "fresh";
  const liveStatus = !connected ? "Server disconnected" :
    fresh ? "Updated" : status === "idle" ? "No live scores" : `Live data ${status}`;
  const automatic = state.autoTake?.status === "error" ? null : state.autoTake;
  const failure = state.autoTake?.status === "error" ? state.autoTake
    : failedInPreview(state, commandError) ? commandError : null;
  const retry = failure !== null && selectedSet !== null && !(alreadyLive && visible);
  const showFailure = failure !== null && connected && !switching && !pending("set.select");

  function previewStatus(): string {
    if (!connected) return "Server disconnected";
    if (taking) return "Refreshing scores…";
    if (pending("live.restore")) return "Restoring previous set…";
    if (pending("set.select")) return "Loading preview…";
    if (!selectedSet) return "Select a set from the bracket";
    if (alreadyLive && visible) return "Already on air";
    if (preview.status === "stale") return "Preview scores may be stale";
    if (preview.players.includes(null)) return "Waiting for players";
    return "Ready to broadcast";
  }

  const autoHelp = "Select a set before the live set ends. When StartGG marks the live set completed, a cancellable 10-second countdown starts.";
  const url = overlayUrl();
  const activeTemplate =
    OVERLAY_TEMPLATES.find(
      (template) =>
        template.id === state.operator.presentation.overlayTemplateId,
    ) ?? OVERLAY_TEMPLATES[0];

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("Overlay URL copied.");
    } catch (error) {
      setCopyStatus(
        error instanceof Error
          ? `Could not copy: ${error.message}`
          : "Could not copy the overlay URL.",
      );
    }
  };

  return (
    <aside className="scene" aria-label="Broadcast controls" ref={deskRef}>
      <div className={`scene__desk${onAir ? " scene__desk--on-air" : ""}`}>
        <SceneBoard side="live" view={state.overlay} heading={liveLabel}>
          <p role="status">
            {liveStatus}
            {lastUpdatedAt !== null && `${fresh ? " " : " · "}${formatTime(lastUpdatedAt)}`}
          </p>
          {!visible && (hasLive || switching) && (
            <button
              className="button button--quiet button--small"
              type="button"
              disabled={!connected || pending("overlay.visibility")}
              onClick={() => send({ type: "overlay.visibility", visible: !switching })}
            >
              {pending("overlay.visibility") ? "Updating output…" :
                switching ? "Cancel transition" : "Show overlay"}
            </button>
          )}
        </SceneBoard>
        <SceneBoard side="preview" view={preview} heading="Preview">
          {showFailure ? (
            <>
              <p className="scene__warning" role="alert">{goLiveFailure(failure)}</p>
              <button
                className="button button--quiet button--small"
                type="button"
                disabled={pending("live.auto.cancel")}
                onClick={() => {
                  if (failure === commandError) dismissError();
                  else send({ type: "live.auto.cancel" });
                }}
              >
                Dismiss
              </button>
            </>
          ) : automatic === null ? (
            <p role="status">{previewStatus()}</p>
          ) : (
            <>
              <p className="scene__warning" role="status">
                {!connected ? "Auto-live status unknown" :
                  automatic.status === "taking" ? "Refreshing scores…" :
                    `Going live in ${String(countdownSeconds)}s`}
              </p>
              <button
                className="button button--quiet button--small"
                type="button"
                disabled={!connected || pending("live.auto.cancel")}
                onClick={() => send({ type: "live.auto.cancel" })}
              >
                Cancel auto-live
              </button>
            </>
          )}
        </SceneBoard>
        <button
          className="button button--load scene__take"
          type="button"
          disabled={!connected || selectedSet === null || (alreadyLive && visible) || switching ||
            pending("set.select") || pending("overlay.visibility")}
          onClick={() => {
            if (state.event !== null && selectedSet !== null) {
              send({ type: "live.take", eventId: state.event.id, setId: selectedSet.id });
            }
          }}
        >
          {taking ? "Going live…" : retry ? "Retry going live" : "Go live"}
        </button>
      </div>

      <div className="scene__toolbar" role="group" aria-label="Broadcast controls and settings">
        <button
          className="button button--small button--quiet"
          type="button"
          title="Swap player sides on the live overlay and preview"
          disabled={!connected || !hasLive || switching || pending("presentation.swap")}
          onClick={() => send({ type: "presentation.swap" })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18l-5-5M21 17H3l5 5" /></svg>
          Swap sides
        </button>
        <button
          className="button button--small button--quiet"
          type="button"
          disabled={!connected || pending("refresh") || pending("event.load") ||
            // A saved event that failed to restore can still be refreshed.
            (state.event === null && state.operator.eventInput.trim() === "")}
          onClick={() => send({ type: "refresh" })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3v6h-6M3 21v-6h6M21 9a9 9 0 0 0-17-1M3 15a9 9 0 0 0 17 1" /></svg>
          {pending("refresh") ? "Refreshing…" : "Refresh data"}
        </button>
        <label className="auto-take-setting" title={autoHelp}>
          <input
            className="switch"
            type="checkbox"
            role="switch"
            checked={state.operator.autoTakeEnabled}
            aria-describedby="auto-take-help"
            disabled={!connected || pending("live.auto.settings")}
            onChange={() => send({ type: "live.auto.settings", enabled: !state.operator.autoTakeEnabled })}
          />
          <span>Auto-live <span aria-hidden="true">{state.operator.autoTakeEnabled ? "On" : "Off"}</span></span>
        </label>
        <span id="auto-take-help" hidden>{autoHelp}</span>
        <button
          className="button button--small button--quiet scene__settings-toggle"
          type="button"
          aria-expanded={settingsOpen}
          aria-controls="scene-settings"
          onClick={() => setSettingsOpen(!settingsOpen)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h4m6 0h8M3 18h8m6 0h4" /><circle cx="10" cy="6" r="3" /><circle cx="14" cy="18" r="3" /></svg>
          Settings
        </button>
      </div>
      <div id="scene-settings" hidden={!settingsOpen}>
        <div className="scene-settings__body">
          <section className="scene-settings__appearance" aria-label="Appearance settings">
            <div className="scene-settings__heading">
              <h3>Appearance</h3>
              <span>Applies live</span>
            </div>
            <fieldset className="overlay-picker">
              <legend>Design</legend>
              <div>
                {OVERLAY_TEMPLATES.map((template) => (
                  <button
                    type="button"
                    key={template.id}
                    title={template.description}
                    disabled={!connected || pending("overlay.select")}
                    aria-pressed={template.id === activeTemplate.id}
                    onClick={() => send({ type: "overlay.select", templateId: template.id })}
                  >
                    {template.name}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="metadata-picker">
              <legend>Player details</legend>
              <p id="metadata-help">Choose up to two. Uncheck one to replace it. Minimal hides these details.</p>
              <div>
                {OVERLAY_METADATA_FIELDS.map((field) => {
                  const selected = state.operator.presentation.metadataFields.includes(field);
                  return (
                    <label key={field}>
                      <input
                        type="checkbox"
                        checked={selected}
                        aria-describedby="metadata-help"
                        disabled={!connected || pending("presentation.metadata") ||
                          (!selected && state.operator.presentation.metadataFields.length >= 2)}
                        onChange={() => send({
                          type: "presentation.metadata",
                          fields: selected
                            ? state.operator.presentation.metadataFields.filter((value) => value !== field)
                            : [...state.operator.presentation.metadataFields, field],
                        })}
                      />
                      {OVERLAY_METADATA_LABELS[field]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </section>

          <section className="overlay-link" aria-label="OBS source settings">
            <h3>OBS source</h3>
            <p>1920 × 1080 · transparent</p>
            <code title={url}>{url}</code>
            <div>
              <button
                className="button button--small"
                type="button"
                onClick={() => { void copy(); }}
              >
                Copy URL
              </button>
              <a
                className="button button--small button--quiet"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                Open overlay
              </a>
            </div>
            <output aria-live="polite">{copyStatus}</output>
          </section>
        </div>
      </div>
    </aside>
  );
}
