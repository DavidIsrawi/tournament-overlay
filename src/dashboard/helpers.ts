import type {
  ConnectionState,
  NormalizedPhaseGroup,
  NormalizedSet,
} from "../shared/contracts.ts";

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
  readonly variant: "error" | "warning";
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
    case "loading":
    case "stale":
      return "warn";
    case "error":
      return "bad";
    case "idle":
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

export function connectionNotice(
  connection: ConnectionState,
  socketError: string | null,
): ConnectionNotice | null {
  const message = connection.message ?? socketError;
  if (message === null) {
    return null;
  }

  const title =
    connection.status === "error"
      ? "Provider needs attention"
      : connection.status === "loading"
        ? "Loading tournament data"
        : "Showing last known tournament data";

  return {
    canRetry: connection.status !== "loading",
    message,
    title,
    tone: providerTone(connection.status),
    variant: connection.status === "error" ? "error" : "warning",
  };
}
