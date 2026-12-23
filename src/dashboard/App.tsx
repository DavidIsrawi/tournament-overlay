import { useTournamentSocket } from "../shared/browser-client.ts";
import type { ClientCommand } from "../shared/contracts.ts";
import { BracketWorkspace } from "./components/BracketWorkspace.tsx";
import { PoolPicker } from "./components/PoolPicker.tsx";
import { SceneRail } from "./components/SceneRail.tsx";
import { TokenSetup } from "./components/TokenSetup.tsx";
import { AboutUpdates } from "./components/AboutUpdates.tsx";
import { useUpdates } from "./useUpdates.ts";
import {
  bracketShowsLoading,
  buildBracketPhases,
  commandErrorTitle,
  connectionNotice,
  failedInPreview,
  formatTime,
  poolToOpen,
  readDismissedUpdate,
  retryCommand,
  saveDismissedUpdate,
  type EventInput,
  type StatusTone,
} from "./helpers.ts";
import {
  useState,
  useRef,
  useEffect,
  type FormEvent,
  type ReactNode,
} from "react";

function StatusDot({ tone }: { readonly tone: StatusTone }): ReactNode {
  return <span className={`status-dot status-dot--${tone}`} aria-hidden="true" />;
}

function Notice({
  tone,
  variant,
  title,
  message,
  children,
}: {
  readonly tone: StatusTone;
  readonly variant: "error" | "warning" | "info";
  readonly title: string;
  readonly message: string;
  readonly children?: ReactNode;
}): ReactNode {
  return (
    <div className={`notice notice--${variant}`} role={variant === "error" ? "alert" : "status"}>
      <StatusDot tone={tone} />
      <span>
        <strong>{title}</strong>
        <small>{message}</small>
      </span>
      {children}
    </div>
  );
}

function setCountLabel(count: number): string {
  return `${String(count)} ${count === 1 ? "set" : "sets"}`;
}

export function App(): ReactNode {
  const { state, socketStatus, error, commandError, sendCommand, pendingCommands, dismissError, upgradeRequired } =
    useTournamentSocket("dashboard");
  const [providerInput, setProviderId] = useState<string | null>(null);
  const [eventDraft, setEventInput] = useState<string | null>(null);
  const [showTokenSetup, setShowTokenSetup] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const updates = useUpdates(state?.startedAt);
  const available = updates.enabled && updates.result?.status === "available" ? updates.result.latestVersion : null;
  const aboutLabel = available === null ? "About & updates" : `Update available · v${available}`;
  const [dismissedUpdate, setDismissedUpdate] = useState(readDismissedUpdate);
  const [showEventSetup, setShowEventSetup] = useState(false);
  useEffect(() => {
    if (state?.event?.id !== undefined) {
      setShowEventSetup(false);
    }
  }, [state?.event?.id]);
  const lastPools = useRef(new Map<string, string>());
  const phases = buildBracketPhases(state?.event?.phaseGroups ?? []);
  const selectedPoolId = state?.operator.selectedPhaseGroupId ?? null;
  const activePhase = phases.find((phase) =>
    phase.groups.some((group) => group.id === selectedPoolId),
  );
  const activePhaseId = activePhase?.id;
  useEffect(() => {
    if (activePhaseId !== undefined && selectedPoolId !== null) {
      lastPools.current.set(activePhaseId, selectedPoolId);
    }
  }, [activePhaseId, selectedPoolId]);
  const aboutButton = useRef<HTMLButtonElement>(null);
  const dismissUpdate = (): void => {
    if (available === null) return;
    saveDismissedUpdate(available);
    setDismissedUpdate(available);
  };
  const closeAbout = (): void => {
    // The panel already showed the update, so its notice shouldn't return.
    dismissUpdate();
    setShowAbout(false);
    aboutButton.current?.focus();
  };
  const providerId = providerInput ?? state?.operator.providerId ?? "startgg";
  const eventInput = eventDraft ?? state?.operator.eventInput ?? "";
  const connected = socketStatus === "connected";
  const pending = (type: string): boolean => pendingCommands.some((command) => command.type === type);
  const loadingEvent = pending("event.load");
  const eventId = state?.event?.id;
  const bracketFresh = state?.connection.status === "fresh";
  // Editing the event or opening a pool clears this, which leaves setup open.
  const reloadingEventId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (loadingEvent) return;
    // Loading the same event again doesn't change its ID, so close setup here instead.
    if (reloadingEventId.current !== undefined && reloadingEventId.current === eventId &&
        connected && bracketFresh && commandError?.command?.type !== "event.load") {
      setShowEventSetup(false);
    }
    reloadingEventId.current = undefined;
  }, [loadingEvent, eventId, connected, bracketFresh, commandError]);

  const submittedEvent = useRef<EventInput | null>(null);
  const sendEventCommand = (command: ClientCommand): boolean => {
    const sent = sendCommand(command);
    if (sent && command.type === "event.load") {
      submittedEvent.current = command;
    }
    return sent;
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (sendEventCommand({ type: "event.load", providerId, input: eventInput })) {
      reloadingEventId.current = eventId;
    }
  };

  if (state === null || upgradeRequired) {
    return (
      <div className="boot-screen">
        <div className="mini-helm" aria-hidden="true">
          TO
        </div>
        <h1>{upgradeRequired ? "Application updated" : "Connecting to tournament server"}</h1>
        <p>{error ?? "Waiting for the first synchronized state snapshot…"}</p>
        {upgradeRequired && (
          <>
            <p>After reloading the dashboard, refresh the OBS browser source as well.</p>
            <button className="button button--load" type="button" onClick={() => window.location.reload()}>
              Reload dashboard
            </button>
          </>
        )}
      </div>
    );
  }

  const updateNotice = available !== null && available !== dismissedUpdate && !showAbout && (
    <Notice
      tone="good"
      variant="info"
      title="Update available"
      message={`Version ${available}`}
    >
      <div className="notice__actions">
        <button className="button button--small" type="button" onClick={() => setShowAbout(true)}>
          View
        </button>
        <button className="button button--small button--quiet" type="button" onClick={dismissUpdate}>
          Dismiss
        </button>
      </div>
    </Notice>
  );

  const startGgProvider = state.providers.find(
    (provider) => provider.id === "startgg",
  );

  if (!startGgProvider?.configured || showTokenSetup) {
    if (showAbout) {
      return <div className="setup-screen"><AboutUpdates updates={updates} onClose={closeAbout} /></div>;
    }
    return (
      <>
        <TokenSetup
          canCancel={startGgProvider?.configured === true}
          onCancel={() => setShowTokenSetup(false)}
          onSaved={() => {
            setShowTokenSetup(false);
            // The failure may have been the old token, and a refresh wouldn't clear it.
            if (commandError?.command?.type === "event.load") dismissError();
          }}
          aboutLabel={aboutLabel}
          onAbout={() => setShowAbout(true)}
        />
        <div className="notices">{updateNotice}</div>
      </>
    );
  }

  const notice = bracketShowsLoading(state) ? null : connectionNotice(state.connection);
  const actionError = commandError ??
    (error === null ? null : { code: "connection_error", message: error, command: null });
  const pools = activePhase !== undefined && activePhase.groups.length > 1 ? activePhase.groups : [];
  const selectGroup = (phaseGroupId: string): void => {
    reloadingEventId.current = undefined;
    sendCommand({ type: "phase.select", phaseGroupId });
  };

  return (
    <div className="app-shell">
      <header className="command">
        <a className="brand" href="/" aria-label="Tournament Overlay home">
          <span className="brand__mark">TO</span>
          <span>
            <strong>Tournament Overlay</strong>
            <small>Local broadcast control</small>
          </span>
        </a>

        {(state.event === null || showEventSetup) && <form id="event-setup" className="event-loader" onSubmit={submit}>
          <label>
            <span>Provider</span>
            <select
              value={providerId}
              onChange={(event) => setProviderId(event.target.value)}
            >
              {state.providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                  {provider.configured ? "" : " · token required"}
                </option>
              ))}
            </select>
          </label>
          <label className="event-loader__input">
            <span>Event URL or slug</span>
            <input
              required
              value={eventInput}
              placeholder="https://www.start.gg/tournament/…/event/…"
              onChange={(event) => {
                reloadingEventId.current = undefined;
                setEventInput(event.target.value);
              }}
            />
          </label>
          <button
            className="button button--load"
            type="submit"
            disabled={!connected || loadingEvent}
          >
            {loadingEvent ? "Loading…" : "Load event"}
          </button>
        </form>}

        <div className="command__status">
          <div className="health" aria-live="polite">
            <StatusDot tone={socketStatus === "connected" ? "good" : "warn"} />
            <span>
              <strong>
                {socketStatus === "connected" ? "Server live" : socketStatus}
              </strong>
              <small>
                {state.connection.status === "fresh"
                  ? `Bracket updated ${formatTime(state.connection.lastUpdatedAt)}`
                  : `Bracket ${state.connection.status}`}
              </small>
            </span>
          </div>
          <button
            className="button button--small button--load"
            type="button"
            aria-expanded={state.event === null || showEventSetup}
            aria-controls="event-setup"
            disabled={state.event === null}
            onClick={() => setShowEventSetup(!showEventSetup)}
          >
            {showEventSetup ? "Close event setup" : "Change event"}
          </button>
          <div className="command__links">
            <button
              className="token-settings"
              type="button"
              onClick={() => setShowTokenSetup(true)}
            >
              API token
            </button>
            <button
              className={available === null ? "token-settings" : "token-settings update-badge"}
              type="button"
              ref={aboutButton}
              aria-expanded={showAbout}
              onClick={showAbout ? closeAbout : () => setShowAbout(true)}
            >
              {aboutLabel}
            </button>
          </div>
        </div>
      </header>

      {showAbout && <AboutUpdates updates={updates} onClose={closeAbout} />}

      <SceneRail
        state={state}
        send={sendCommand}
        connected={connected}
        pendingCommands={pendingCommands}
        commandError={commandError}
        dismissError={dismissError}
      />

      <nav className="phase-tabs" aria-label="Bracket phases">
        <div className="phase-tabs__choices">
          {phases.map((phase) => {
            const first = phase.groups[0];
            if (!first) return null;
            const current = phase === activePhase;
            return (
              <button
                type="button"
                key={phase.id}
                disabled={!connected || (current && pending("phase.select"))}
                aria-current={current ? "page" : undefined}
                onClick={current ? undefined : () => {
                  const pool = poolToOpen(phase, lastPools.current.get(phase.id));
                  if (pool) selectGroup(pool.id);
                }}
              >
                {phase.label}
                {phase.groups.length > 1 ? (
                  <small>{phase.groups.length} pools</small>
                ) : first.setsLoaded && (
                  <small>{setCountLabel(first.sets.length)}</small>
                )}
              </button>
            );
          })}
        </div>
        {/* Mounting with the pools lets the row scroll to a restored selection. */}
        {pools.length > 0 && (
          <PoolPicker
            pools={pools}
            selectedId={selectedPoolId}
            disabled={!connected}
            onSelect={selectGroup}
          />
        )}
      </nav>

      <div className="workspace">
        <BracketWorkspace
          state={state}
          phaseLabel={activePhase?.label ?? "Bracket"}
          poolLabel={pools.find((pool) => pool.id === selectedPoolId)?.label}
          send={sendCommand}
          disabled={!connected || pending("set.select")}
        />
      </div>

      <div className="notices">
        {!connected && (
          <Notice
            tone="bad"
            variant="error"
            title="Server disconnected"
            message="Reconnecting automatically. If this continues, check that Tournament Overlay is still running."
          />
        )}
        {notice !== null && (
          <Notice {...notice}>
            {notice.canRetry && (
              <button
                className="button button--small"
                type="button"
                disabled={!connected || pending("refresh") || pending("event.load") ||
                  (state.connection.failure?.action === "load_event" && eventInput.trim() === "")}
                onClick={() => sendEventCommand(
                  retryCommand(state, { providerId, input: eventInput }, submittedEvent.current),
                )}
              >
                Try again
              </button>
            )}
          </Notice>
        )}
        {state.liveConnection.message !== null && (
          <Notice
            tone="warn"
            variant="warning"
            title="Couldn't update live set"
            message={state.liveConnection.message}
          />
        )}
        {connected && actionError !== null && !failedInPreview(state, actionError) && (
          <Notice
            tone="bad"
            variant="error"
            title={commandErrorTitle(actionError)}
            message={actionError.message}
          >
            <button className="button button--small" type="button" onClick={dismissError}>Dismiss</button>
          </Notice>
        )}
        {updateNotice}
      </div>
    </div>
  );
}
