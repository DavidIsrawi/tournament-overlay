import type {
  ClientCommand,
  NormalizedSet,
  ServerState,
} from "../../shared/contracts.ts";
import {
  buildVisibleRounds,
  type BracketPool,
  type SetFilter,
} from "../helpers.ts";
import { POOL_BUTTON_LIMIT } from "./PoolPicker.tsx";
import {
  useMemo,
  useState,
  type ReactNode,
} from "react";

function SetCard({
  set,
  selected,
  live,
  liveVisible,
  disabled,
  onSelect,
}: {
  readonly set: NormalizedSet;
  readonly selected: boolean;
  readonly live: boolean;
  readonly liveVisible: boolean;
  readonly disabled: boolean;
  readonly onSelect: () => void;
}): ReactNode {
  return (
    <button
      className={`set-card set-card--${set.state}`}
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      <span className="set-card__topline">
        <span>{set.identifier}</span>
        <span>{live ? (liveVisible ? "On air" : "Hidden") : set.state}</span>
      </span>
      {set.entrants.map((slot, index) => (
        <span className="set-card__entrant" key={slot?.entrant.id ?? index}>
          <span>
            {slot?.entrant.seed === null || slot?.entrant.seed === undefined
              ? null
              : `${String(slot.entrant.seed)} · `}
            {slot?.entrant.name ?? "TBD"}
          </span>
          <strong>{slot === null ? "—" : slot.score ?? 0}</strong>
        </span>
      ))}
    </button>
  );
}

function AnchorIcon(): ReactNode {
  return (
    <svg className="anchor" viewBox="0 0 64 72" aria-hidden="true">
      <circle cx="32" cy="10" r="7" />
      <path d="M32 17v38M18 29h28M12 43c2 15 10 22 20 22s18-7 20-22M12 43l-7 9M12 43l10 2M52 43l7 9M52 43l-10 2" />
    </svg>
  );
}

export function BracketWorkspace({
  state,
  phaseLabel,
  pools,
  onSelectPool,
  send,
  disabled,
  connected,
}: {
  readonly state: ServerState;
  readonly phaseLabel: string;
  // Empty unless the phase has more than one pool.
  readonly pools: readonly BracketPool[];
  readonly onSelectPool: (poolId: string) => void;
  readonly send: (command: ClientCommand) => boolean;
  readonly disabled: boolean;
  readonly connected: boolean;
}): ReactNode {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SetFilter>("pending");
  const group = state.event?.phaseGroups.find(
    (candidate) => candidate.id === state.operator.selectedPhaseGroupId,
  );
  const rounds = useMemo(
    () => buildVisibleRounds(group?.sets ?? [], query, filter),
    [filter, group?.sets, query],
  );
  const poolLabel = pools.find((pool) => pool.id === group?.id)?.label;
  const heading = poolLabel === undefined ? phaseLabel : `${phaseLabel} · ${poolLabel}`;
  const otherPools = pools.length <= POOL_BUTTON_LIMIT
    ? pools.filter((pool) => pool.id !== group?.id)
    : [];
  const search = query.trim();
  const visibleSetCount = rounds.reduce(
    (total, round) => total + round.sets.length,
    0,
  );

  return (
    <main className="bracket">
      <div className="bracket__tools">
        <div>
          <h1>{heading}</h1>
          <p>
            {state.operator.autoTakeEnabled
              ? "Select the next set before the live set ends. Auto-live takes it on air after a 10-second countdown."
              : "Select a set to preview, then choose Go live to put it on air."}
          </p>
          <p>
            {group === undefined
              ? "Load an event to browse its phase groups."
              : !group.setsLoaded && state.connection.message !== null
                ? state.connection.message
              : `${visibleSetCount.toString()} visible sets · ${rounds.length.toString()} rounds`}
          </p>
        </div>
        <label className="search-field">
          <span className="sr-only">Search sets</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m15.5 15.5 5 5" />
          </svg>
          <input
            type="search"
            value={query}
            placeholder="Search player, set, or round"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="filter-field">
          <span>Show</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as SetFilter)}
          >
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </select>
        </label>
      </div>

      {group === undefined ? (
        <div className="empty-state">
          <AnchorIcon />
          <h2>No bracket loaded</h2>
          <p>Enter a StartGG event URL or slug in the controls above.</p>
        </div>
      ) : !group.setsLoaded && rounds.length === 0 && state.connection.status === "loading" ? (
        <div className="empty-state">
          <h2>Loading bracket</h2>
          <p>{state.connection.message ?? "Fetching sets from StartGG…"}</p>
        </div>
      ) : !group.setsLoaded && rounds.length === 0 ? (
        <div className="empty-state">
          <h2>Sets not loaded</h2>
          <p>{state.connection.message ?? "Refresh data to load this bracket."}</p>
        </div>
      ) : rounds.length === 0 ? (
        <div className="empty-state">
          <h2>
            {`No ${filter} sets${search === "" ? "" : ` match "${search}"`}${poolLabel === undefined ? "" : ` in ${poolLabel}`}`}
          </h2>
          <p>
            {search === "" ? "Choose the other set-state filter" : "Clear the search or choose the other set-state filter"}
            {poolLabel === undefined ? "." : ". You can also check another pool."}
          </p>
          {otherPools.length > 0 && (
            <div className="empty-state__pools" role="group" aria-label="Other pools">
              {otherPools.map((pool) => (
                <button
                  className="button button--quiet button--small"
                  type="button"
                  key={pool.id}
                  disabled={!connected}
                  onClick={() => onSelectPool(pool.id)}
                >
                  {pool.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounds" aria-label={`${heading} bracket`}>
          {rounds.map((round) => (
            <section className="round" key={round.name}>
              <header>
                <h2>{round.name}</h2>
                <span>{round.sets.length}</span>
              </header>
              <div className="round__sets">
                {round.sets.map((set) => (
                  <SetCard
                    key={set.id}
                    set={set}
                    selected={state.operator.selectedSetId === set.id}
                    live={state.operator.liveSelection?.providerId === state.event?.providerId &&
                      state.operator.liveSelection?.eventInput === state.event?.slug &&
                      state.overlay.setId === set.id}
                    liveVisible={state.operator.presentation.overlayVisible}
                    disabled={disabled}
                    onSelect={() => send({ type: "set.select", setId: set.id })}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
