import type {
  BracketAction,
  BracketConnectionState,
  ClientCommand,
  ConnectionState,
  NormalizedPhaseGroup,
  NormalizedSet,
  ServerState,
} from "../shared/contracts.ts";
import type { CommandError } from "../shared/command-tracker.ts";

export type StatusTone = "good" | "warn" | "bad" | "muted";

export interface VisibleRound {
  readonly name: string;
  readonly order: number;
  readonly sets: readonly NormalizedSet[];
}

export interface ConnectionNotice {
  readonly canRetry: boolean;
  readonly message: string;
  readonly title: string;
  readonly tone: StatusTone;
  readonly variant: "error" | "warning" | "info";
}

function labelChoices<T extends { readonly name: string }>(choices: readonly T[]) {
  // Reserve provider labels before assigning names to missing or duplicate entries.
  const reserved = new Set(choices.map(({ name }) => name.trim()));
  const counts = new Map<string, number>();
  return choices.map((choice) => {
    const name = choice.name.trim();
    if (name && !counts.has(name)) {
      counts.set(name, 1);
      return { ...choice, label: name };
    }

    let count = counts.get(name) ?? 0;
    let label: string;
    do {
      count += 1;
      label = name ? `${name} (${String(count)})` : `Unnamed ${String(count)}`;
    } while (reserved.has(label));
    reserved.add(label);
    counts.set(name, count);
    return { ...choice, label };
  });
}

// StartGG identifies most pools with a bare code such as "2" or "B12".
function poolName(identifier: string): string {
  const name = identifier.trim();
  return /^(?:[a-z]{1,2}\d*|\d+)$/i.test(name) ? `Pool ${name}` : name;
}

export function buildBracketPhases(groups: readonly NormalizedPhaseGroup[]) {
  // Older snapshots only carry the phase name.
  const phases = Map.groupBy(groups, (group) =>
    group.phaseId === undefined ? `name:${group.phaseName}` : `id:${group.phaseId}`,
  );
  return labelChoices(Array.from(phases, ([id, members]) => ({
    id,
    name: members[0]?.phaseName ?? "",
    groups: labelChoices(members.map((group) => ({ ...group, name: poolName(group.name) }))),
  })));
}

export type BracketPhase = ReturnType<typeof buildBracketPhases>[number];
export type BracketPool = BracketPhase["groups"][number];

export function poolToOpen(phase: BracketPhase, lastPoolId: string | undefined): BracketPool | undefined {
  return phase.groups.find((group) => group.id === lastPoolId) ?? phase.groups[0];
}

export function countLabel(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? "" : "s"}`;
}

// The phase tab counts every set, so say how many of those are showing.
export function bracketCountLabel(visibleSets: number, totalSets: number, rounds: number): string {
  const sets = countLabel(totalSets, "set");
  return `${visibleSets === totalSets ? sets : `${String(visibleSets)} of ${sets}`} · ${countLabel(rounds, "round")}`;
}

export function formatTime(value: string | null): string {
  if (value === null) {
    return "Never";
  }
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

const DISMISSED_UPDATE_KEY = "dismissed-update";

export function readDismissedUpdate(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_UPDATE_KEY);
  } catch {
    return null;
  }
}

export function saveDismissedUpdate(version: string): void {
  try {
    window.localStorage.setItem(DISMISSED_UPDATE_KEY, version);
  } catch {
    // Browsers can block storage. The dismissal then lasts until the page reloads.
  }
}

export function overlayUrl(): string {
  if (import.meta.env.DEV) {
    return `${window.location.protocol}//${window.location.hostname}:5174/overlay/`;
  }
  return new URL("/overlay/", window.location.origin).toString();
}

function entrantLabel(set: NormalizedSet): string {
  const [left, right] = set.entrants;
  return `${left?.entrant.name ?? "TBD"} vs ${right?.entrant.name ?? "TBD"}`;
}

function providerTone(status: ConnectionState["status"]): StatusTone {
  switch (status) {
    case "fresh":
      return "good";
    case "stale":
      return "warn";
    case "error":
      return "bad";
    case "idle":
    case "loading":
      return "muted";
  }
}

export function buildVisibleRounds(
  sets: readonly NormalizedSet[],
  query: string,
  showCompleted: boolean,
): readonly VisibleRound[] {
  const normalizedQuery = query.trim().toLowerCase();
  const byRound = new Map<
    string,
    { readonly order: number; sets: NormalizedSet[] }
  >();

  for (const set of sets) {
    const matchesQuery =
      normalizedQuery.length === 0 ||
      `${set.identifier} ${set.round.name} ${entrantLabel(set)}`
        .toLowerCase()
        .includes(normalizedQuery);
    if (!matchesQuery || (!showCompleted && set.state === "completed")) {
      continue;
    }

    const round = byRound.get(set.round.name);
    if (round === undefined) {
      byRound.set(set.round.name, {
        order: set.round.order,
        sets: [set],
      });
    } else {
      round.sets.push(set);
    }
  }

  return [...byRound.entries()]
    .map(([name, round]) => ({ name, ...round }))
    .sort((left, right) => {
      const leftBracket = left.order < 0 ? 1 : 0;
      const rightBracket = right.order < 0 ? 1 : 0;
      return (
        leftBracket - rightBracket ||
        Math.abs(left.order) - Math.abs(right.order) ||
        left.name.localeCompare(right.name)
      );
    });
}

// The bracket area reports loading itself until the selected pool has all its sets.
export function bracketShowsLoading({ connection, event, operator }: ServerState): boolean {
  return connection.status === "loading" && !event?.phaseGroups.some(
    (group) => group.id === operator.selectedPhaseGroupId && group.setsLoaded,
  );
}

const BRACKET_FAILURE_TITLES: Readonly<Record<BracketAction, string>> = {
  load_event: "Couldn't load event",
  load_bracket: "Couldn't load bracket",
  refresh_bracket: "Couldn't refresh bracket",
  save_settings: "Couldn't save settings",
  restore_settings: "Couldn't restore settings",
};

export function connectionNotice(connection: BracketConnectionState): ConnectionNotice | null {
  const { failure, message, status } = connection;
  if (message === null) {
    return null;
  }

  return {
    canRetry: status !== "loading" && failure?.retryable !== false,
    message,
    title: status === "loading" ? "Loading tournament data"
      : failure === null ? "Showing last known tournament data"
        : BRACKET_FAILURE_TITLES[failure.action],
    tone: providerTone(status),
    variant: status === "error" ? "error" : status === "loading" ? "info" : "warning",
  };
}

export interface EventInput {
  readonly providerId: string;
  readonly input: string;
}

// After a failed event load, retries the event in the field if it was edited.
// Otherwise a refresh retries the same event and keeps the pool and preview set.
// A submitted URL counts as unedited, since the server stores it as a slug.
export function retryCommand(state: ServerState, field: EventInput, submitted: EventInput | null): ClientCommand {
  const input = field.input.trim();
  const { providerId, eventInput } = state.operator;
  const edited = [{ providerId, input: eventInput }, submitted].every((known) =>
    known?.providerId !== field.providerId || known.input.trim() !== input);
  return state.connection.failure?.action === "load_event" && edited
    ? { type: "event.load", providerId: field.providerId, input }
    : { type: "refresh" };
}

export function commandErrorTitle({ code, command }: CommandError): string {
  if (code === "persistence_failed") return "Couldn't save settings";
  if (code === "connection_lost") return "Action not confirmed";
  switch (command?.type) {
    case undefined:
      return "Server error";
    case "event.load":
      return "Couldn't load event";
    case "phase.select":
      return "Couldn't load bracket";
    case "refresh":
      return "Couldn't refresh bracket";
    case "set.select":
      return "Couldn't select set";
    case "live.take":
      return "Couldn't go live";
    case "overlay.visibility":
      return "Couldn't show overlay";
    default:
      return "Couldn't apply change";
  }
}

export function goLiveFailure({ code, message }: Pick<CommandError, "code" | "message">): string {
  // The set is already on air when its settings fail to save.
  return code === "persistence_failed" ? message : `Couldn't go live. ${message}`;
}

// Preview reports a failed Go live while it still shows that set.
export function failedInPreview(state: ServerState, error: CommandError | null): boolean {
  return error?.command?.type === "live.take" && error.command.eventId === state.event?.id &&
    error.command.setId === state.operator.selectedSetId;
}
