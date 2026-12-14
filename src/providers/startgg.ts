import type {
  EntrantProfile,
  NormalizedEvent,
  NormalizedSet,
  ProviderDescriptor,
} from "../shared/contracts.ts";
import { ClientError, GraphQLClient, gql } from "graphql-request";
import { z } from "zod";
import {
  ProviderError,
  type PhaseGroupLoadOptions,
  type ProviderRequestOptions,
  type TournamentDataProvider,
} from "./index.ts";

const STARTGG_ENDPOINT = "https://api.start.gg/gql/alpha";

const idSchema = z.union([z.string(), z.number()]).transform(String);

const entrantSchema = z.object({
  id: idSchema,
  name: z.string(),
  initialSeedNum: z.number().nullable().optional(),
  participants: z
    .array(
      z.object({
        gamerTag: z.string(),
        prefix: z.string().nullable().optional(),
        user: z
          .object({
            genderPronoun: z.string().nullable().optional(),
            location: z
              .object({
                country: z.string().nullable().optional(),
                state: z.string().nullable().optional(),
              })
              .nullable()
              .optional(),
          })
          .nullable()
          .optional(),
      }),
    )
    .optional(),
});

const slotSchema = z.object({
  entrant: entrantSchema.nullable(),
  standing: z
    .object({
      stats: z
        .object({
          score: z
            .object({ value: z.number().nullable().optional() })
            .nullable()
            .optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const rawSetSchema = z.object({
  id: idSchema,
  identifier: z.string().nullable().optional(),
  round: z.number().nullable().optional(),
  fullRoundText: z.string().nullable().optional(),
  state: z.number().nullable().optional(),
  winnerId: idSchema.nullable().optional(),
  slots: z.array(slotSchema.nullable()).nullable().optional(),
});

const phaseGroupSchema = z.object({
  id: idSchema,
  displayIdentifier: z.string().nullable().optional(),
  sets: z
    .object({
      nodes: z.array(rawSetSchema.nullable()).nullable().optional(),
    })
    .nullable()
    .optional(),
});

const phaseGroupsSchema = z.object({
  nodes: z.array(phaseGroupSchema.nullable()).nullable().optional(),
});

const eventResponseSchema = z.object({
  event: z
    .object({
      id: idSchema,
      name: z.string(),
      slug: z.string(),
      tournament: z.object({ name: z.string() }),
      phases: z
        .array(
          z
            .object({
              id: idSchema.optional(),
              name: z.string(),
              phaseGroups: phaseGroupsSchema.nullable().optional(),
            })
            .nullable(),
        )
        .nullable()
        .optional(),
    })
    .nullable(),
});

const metadataPhaseGroupsSchema = phaseGroupsSchema.extend({
  nodes: z.array(phaseGroupSchema.nullable()).nullable(),
  pageInfo: z.object({
    totalPages: z.number().int().nonnegative(),
  }),
});

const metadataPhaseSchema = z.object({
  id: idSchema,
  name: z.string(),
  phaseGroups: metadataPhaseGroupsSchema.nullable(),
});

const eventMetadataResponseSchema = eventResponseSchema.extend({
  event: eventResponseSchema.shape.event.unwrap().extend({
    phases: z.array(metadataPhaseSchema.nullable()).nullable().optional(),
  }).nullable(),
});

const phaseGroupsResponseSchema = z.object({
  phase: z.object({
    id: idSchema,
    phaseGroups: metadataPhaseGroupsSchema.nullable(),
  }).nullable(),
});

const setResponseSchema = z.object({
  set: rawSetSchema.nullable(),
});

const EVENT_METADATA_QUERY = gql`
  query TournamentOverlayEventMetadata($slug: String!, $perPage: Int!) {
    event(slug: $slug) {
      id
      name
      slug
      tournament {
        name
      }
      phases {
        id
        name
        phaseGroups(query: { page: 1, perPage: $perPage }) {
          pageInfo {
            totalPages
          }
          nodes {
            id
            displayIdentifier
          }
        }
      }
    }
  }
`;

const PHASE_GROUPS_QUERY = gql`
  query TournamentOverlayPhaseGroups($id: ID!, $page: Int!, $perPage: Int!) {
    phase(id: $id) {
      id
      phaseGroups(query: { page: $page, perPage: $perPage }) {
        pageInfo {
          totalPages
        }
        nodes {
          id
          displayIdentifier
        }
      }
    }
  }
`;

const PHASE_GROUP_SETS_QUERY = gql`
  query TournamentOverlayPhaseGroupSets(
    $id: ID!
    $page: Int!
    $perPage: Int!
  ) {
    phaseGroup(id: $id) {
      sets(page: $page, perPage: $perPage, sortType: STANDARD) {
        pageInfo {
          totalPages
        }
        nodes {
          id
          identifier
          round
          fullRoundText
          state
          winnerId
          slots {
            entrant {
              id
              name
              initialSeedNum
            }
            standing {
              stats {
                score {
                  value
                }
              }
            }
          }
        }
      }
    }
  }
`;

const SET_QUERY = gql`
  query TournamentOverlaySet($id: ID!) {
    set(id: $id) {
      id
      identifier
      round
      fullRoundText
      state
      winnerId
      slots {
        entrant {
          id
          name
          initialSeedNum
          participants {
            gamerTag
            prefix
            user {
              genderPronoun
              location {
                country
                state
              }
            }
          }
        }
        standing {
          stats {
            score {
              value
            }
          }
        }
      }
    }
  }
`;

type RawSet = z.infer<typeof rawSetSchema>;

const phaseGroupSetsResponseSchema = z.object({
  phaseGroup: z
    .object({
      sets: z
        .object({
          pageInfo: z.object({
            totalPages: z.number().int().nonnegative(),
          }),
          nodes: z.array(rawSetSchema.nullable()).nullable().optional(),
        })
        .nullable(),
    })
    .nullable(),
});

const PHASE_GROUPS_PER_PAGE = 50;
const SETS_PER_PAGE = 20;
const DEFAULT_REQUEST_INTERVAL_MS = 1_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 45_000;
const DEFAULT_RATE_LIMIT_RETRY_DELAYS_MS = [60_000, 120_000] as const;

export interface StartGgProviderOptions {
  readonly fetch?: typeof fetch;
  readonly requestIntervalMs?: number;
  readonly requestTimeoutMs?: number;
  readonly rateLimitRetryDelaysMs?: readonly number[];
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("The StartGG request was cancelled.", "AbortError");
}

async function waitForDelay(
  delayMs: number,
  signal: AbortSignal | undefined,
): Promise<void> {
  signal?.throwIfAborted();
  if (delayMs <= 0) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(
        signal === undefined
          ? new Error("Request cancelled.")
          : abortReason(signal),
      );
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function retryAfterMs(error: ClientError, fallbackMs: number): number {
  const value = error.response.headers.get("retry-after");
  if (value === null) {
    return fallbackMs;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1_000);
  }

  const date = Date.parse(value);
  return Number.isNaN(date) ? fallbackMs : Math.max(0, date - Date.now());
}

export function parseStartGgEventInput(input: string): string {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new ProviderError(
      "invalid_event",
      "Enter a StartGG event URL or event slug.",
    );
  }

  if (!trimmed.includes("://")) {
    const slug = trimmed.replace(/^\/+|\/+$/g, "");
    if (!slug.includes("/event/")) {
      throw new ProviderError(
        "invalid_event",
        'Use a full event slug such as "tournament/example/event/singles".',
      );
    }
    return slug;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch (error) {
    throw new ProviderError(
      "invalid_event",
      "The StartGG event URL is not valid.",
      { cause: error },
    );
  }

  if (url.hostname !== "start.gg" && url.hostname !== "www.start.gg") {
    throw new ProviderError(
      "invalid_event",
      "Use an event URL from start.gg.",
    );
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const tournamentIndex = parts.indexOf("tournament");
  const eventIndex = parts.indexOf("event");
  if (
    tournamentIndex < 0 ||
    eventIndex < 0 ||
    eventIndex <= tournamentIndex + 1 ||
    parts[eventIndex + 1] === undefined
  ) {
    throw new ProviderError(
      "invalid_event",
      "Open the event page on StartGG and copy its full URL.",
    );
  }

  return parts.slice(tournamentIndex, eventIndex + 2).join("/");
}

function normalizeEntrant(
  entrant: z.infer<typeof entrantSchema>,
): EntrantProfile {
  const participant =
    entrant.participants?.length === 1 ? entrant.participants[0] : undefined;
  const location = participant?.user?.location;
  return {
    id: entrant.id,
    name: participant?.gamerTag ?? entrant.name,
    prefix: participant?.prefix ?? null,
    seed: entrant.initialSeedNum ?? null,
    pronouns: participant?.user?.genderPronoun ?? null,
    social: null,
    location:
      location === null || location === undefined
        ? null
        : {
            country: location.country ?? null,
            state: location.state ?? null,
          },
  };
}

function normalizeSetState(state: number | null | undefined): NormalizedSet["state"] {
  if (state === 3) {
    return "completed";
  }
  if (state === 2) {
    return "active";
  }
  return "pending";
}

function normalizeSet(
  rawSet: RawSet,
  phaseGroupId: string,
  phaseName: string,
): NormalizedSet {
  const slots = (rawSet.slots ?? []).slice(0, 2).map((slot) => {
    if (slot?.entrant === null || slot?.entrant === undefined) {
      return null;
    }
    return {
      entrant: normalizeEntrant(slot.entrant),
      score: slot.standing?.stats?.score?.value ?? null,
    };
  });

  return {
    id: rawSet.id,
    identifier: rawSet.identifier ?? rawSet.id,
    phaseGroupId,
    phaseName,
    round: {
      name: rawSet.fullRoundText ?? `Round ${String(rawSet.round ?? 0)}`,
      order: rawSet.round ?? 0,
    },
    state: normalizeSetState(rawSet.state),
    winnerId: rawSet.winnerId ?? null,
    entrants: [slots[0] ?? null, slots[1] ?? null],
  };
}

export function normalizeStartGgEvent(
  input: unknown,
  fetchedAt = new Date().toISOString(),
): NormalizedEvent {
  const parsed = eventResponseSchema.safeParse(input);
  if (!parsed.success) {
    throw new ProviderError(
      "invalid_response",
      "StartGG returned tournament data in an unexpected shape.",
      { cause: parsed.error },
    );
  }
  if (parsed.data.event === null) {
    throw new ProviderError(
      "event_not_found",
      "StartGG could not find that event. Check the URL or slug.",
    );
  }

  const event = parsed.data.event;
  const phaseGroups = (event.phases ?? []).flatMap((phase) => {
    if (phase === null) {
      return [];
    }
    const groups = (phase.phaseGroups?.nodes ?? []).filter((group) => group !== null);
    return groups.map((group) => ({
      id: group.id,
      name: group.displayIdentifier ?? (groups.length === 1 ? phase.name : ""),
      phaseId: phase.id,
      phaseName: phase.name,
      setsLoaded: group.sets !== null && group.sets !== undefined,
      setsFetchedAt:
        group.sets !== null && group.sets !== undefined ? fetchedAt : null,
      sets: (group.sets?.nodes ?? []).flatMap((set) =>
        set === null ? [] : [normalizeSet(set, group.id, phase.name)],
      ),
    }));
  });

  return {
    id: event.id,
    providerId: "startgg",
    slug: event.slug,
    name: event.name,
    tournamentName: event.tournament.name,
    phaseGroups,
    fetchedAt,
  };
}

export class StartGgProvider implements TournamentDataProvider {
  public readonly descriptor: ProviderDescriptor;
  readonly #client: GraphQLClient | null;
  readonly #requestIntervalMs: number;
  readonly #requestTimeoutMs: number;
  readonly #rateLimitRetryDelaysMs: readonly number[];
  #lastRequestStartedAt = 0;
  #requestQueue: Promise<void> = Promise.resolve();

  public constructor(
    token: string | undefined,
    options: StartGgProviderOptions = {},
  ) {
    const configured = token !== undefined && token.trim().length > 0;
    this.descriptor = {
      id: "startgg",
      name: "StartGG",
      configured,
    };
    this.#client = configured
      ? new GraphQLClient(STARTGG_ENDPOINT, {
          headers: { authorization: `Bearer ${token.trim()}` },
          ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
        })
      : null;
    this.#requestIntervalMs =
      options.requestIntervalMs ?? DEFAULT_REQUEST_INTERVAL_MS;
    this.#requestTimeoutMs =
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.#rateLimitRetryDelaysMs =
      options.rateLimitRetryDelaysMs ?? DEFAULT_RATE_LIMIT_RETRY_DELAYS_MS;
  }

  public async loadEvent(
    input: string,
    options: ProviderRequestOptions = {},
  ): Promise<NormalizedEvent> {
    this.#requireClient();
    const slug = parseStartGgEventInput(input);
    const response = await this.#request(
      EVENT_METADATA_QUERY,
      { slug, perPage: PHASE_GROUPS_PER_PAGE },
      options.signal,
    );
    const parsed = eventMetadataResponseSchema.safeParse(response);
    if (!parsed.success) {
      throw new ProviderError(
        "invalid_response",
        "StartGG returned tournament data in an unexpected shape.",
        { cause: parsed.error },
      );
    }

    for (const phase of parsed.data.event?.phases ?? []) {
      if (phase === null || phase.phaseGroups === null) {
        continue;
      }

      const groups = new Map(
        (phase.phaseGroups.nodes ?? []).flatMap((group) =>
          group === null ? [] : [[group.id, group] as const],
        ),
      );
      let totalPages = phase.phaseGroups.pageInfo.totalPages;
      for (let page = 2; page <= totalPages; page += 1) {
        const pageResponse = await this.#request(
          PHASE_GROUPS_QUERY,
          { id: phase.id, page, perPage: PHASE_GROUPS_PER_PAGE },
          options.signal,
        );
        const parsedPage = phaseGroupsResponseSchema.safeParse(pageResponse);
        if (!parsedPage.success) {
          throw new ProviderError(
            "invalid_response",
            "StartGG returned phase groups in an unexpected shape.",
            { cause: parsedPage.error },
          );
        }
        if (
          parsedPage.data.phase?.id !== phase.id ||
          parsedPage.data.phase.phaseGroups === null
        ) {
          throw new ProviderError(
            "invalid_response",
            `StartGG could not load the remaining groups for phase "${phase.id}".`,
          );
        }

        const connection = parsedPage.data.phase.phaseGroups;
        totalPages = connection.pageInfo.totalPages;
        for (const group of connection.nodes ?? []) {
          if (group !== null) {
            groups.set(group.id, group);
          }
        }
      }
      phase.phaseGroups.nodes = [...groups.values()];
    }

    options.signal?.throwIfAborted();
    return normalizeStartGgEvent(parsed.data);
  }

  public async loadPhaseGroupSets(
    phaseGroupId: string,
    phaseName: string,
    options: PhaseGroupLoadOptions = {},
  ): Promise<readonly NormalizedSet[]> {
    this.#requireClient();
    return this.#loadPhaseGroupSets(phaseGroupId, phaseName, options);
  }

  public async loadSet(
    setId: string,
    event: NormalizedEvent,
    options: ProviderRequestOptions = {},
  ): Promise<NormalizedSet> {
    this.#requireClient();
    const existing = event.phaseGroups
      .flatMap((phaseGroup) => phaseGroup.sets)
      .find((set) => set.id === setId);
    if (existing === undefined) {
      throw new ProviderError(
        "set_not_found",
        `Set "${setId}" is not part of the selected event.`,
      );
    }

    const response = await this.#request(
      SET_QUERY,
      { id: setId },
      options.signal,
    );
    const parsed = setResponseSchema.safeParse(response);
    if (!parsed.success) {
      throw new ProviderError(
        "invalid_response",
        "StartGG returned set data in an unexpected shape.",
        { cause: parsed.error },
      );
    }
    if (parsed.data.set === null) {
      throw new ProviderError(
        "set_not_found",
        "The selected set is no longer available on StartGG.",
      );
    }

    return normalizeSet(
      parsed.data.set,
      existing.phaseGroupId,
      existing.phaseName,
    );
  }

  #requireClient(): GraphQLClient {
    if (this.#client === null) {
      throw new ProviderError(
        "missing_token",
        "StartGG is not configured. Save an API token in the local setup screen.",
      );
    }
    return this.#client;
  }

  async #loadPhaseGroupSets(
    phaseGroupId: string,
    phaseName: string,
    options: PhaseGroupLoadOptions,
  ): Promise<NormalizedSet[]> {
    const sets: NormalizedSet[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const response = await this.#request(
        PHASE_GROUP_SETS_QUERY,
        {
          id: phaseGroupId,
          page,
          perPage: SETS_PER_PAGE,
        },
        options.signal,
      );
      const parsed = phaseGroupSetsResponseSchema.safeParse(response);
      if (!parsed.success) {
        throw new ProviderError(
          "invalid_response",
          "StartGG returned phase group sets in an unexpected shape.",
          { cause: parsed.error },
        );
      }
      if (parsed.data.phaseGroup === null) {
        throw new ProviderError(
          "phase_group_not_found",
          `StartGG could not find phase group "${phaseGroupId}".`,
        );
      }

      const connection = parsed.data.phaseGroup.sets;
      if (connection === null) {
        return sets;
      }

      totalPages = connection.pageInfo.totalPages;
      if (totalPages === 0) {
        return sets;
      }
      for (const rawSet of connection.nodes ?? []) {
        if (rawSet !== null) {
          sets.push(normalizeSet(rawSet, phaseGroupId, phaseName));
        }
      }
      options.onProgress?.({
        loadedPages: page,
        totalPages,
        sets: [...sets],
      });
      page += 1;
    }

    return sets;
  }

  async #request(
    document: string,
    variables: Record<string, unknown>,
    signal: AbortSignal | undefined,
  ): Promise<unknown> {
    const request = this.#requestQueue.then(() =>
      this.#requestWithRetry(document, variables, signal),
    );
    this.#requestQueue = request.then(
      () => undefined,
      () => undefined,
    );
    return request;
  }

  async #requestWithRetry(
    document: string,
    variables: Record<string, unknown>,
    signal: AbortSignal | undefined,
  ): Promise<unknown> {
    for (let attempt = 0; ; attempt += 1) {
      await this.#paceRequest(signal);
      const timeoutSignal = AbortSignal.timeout(this.#requestTimeoutMs);
      const requestSignal =
        signal === undefined
          ? timeoutSignal
          : AbortSignal.any([signal, timeoutSignal]);

      try {
        return await this.#requireClient().request({
          document,
          variables,
          signal: requestSignal,
        });
      } catch (error) {
        if (signal?.aborted === true) {
          throw abortReason(signal);
        }
        if (timeoutSignal.aborted) {
          throw new ProviderError(
            "request_timeout",
            `StartGG did not respond within ${String(Math.ceil(this.#requestTimeoutMs / 1_000))} seconds.`,
            { cause: error },
          );
        }
        if (error instanceof ClientError && error.response.status === 429) {
          const fallbackDelay = this.#rateLimitRetryDelaysMs[attempt];
          if (fallbackDelay === undefined) {
            throw new ProviderError(
              "rate_limited",
              "StartGG is still rate limiting requests. Wait before refreshing again.",
              { cause: error },
            );
          }
          await waitForDelay(retryAfterMs(error, fallbackDelay), signal);
          continue;
        }
        if (error instanceof ClientError) {
          throw new ProviderError(
            "provider_request_failed",
            `StartGG request failed with HTTP ${String(error.response.status)}.`,
            { cause: error },
          );
        }
        throw error;
      }
    }
  }

  async #paceRequest(signal: AbortSignal | undefined): Promise<void> {
    const waitMs = Math.max(
      0,
      this.#lastRequestStartedAt + this.#requestIntervalMs - Date.now(),
    );
    await waitForDelay(waitMs, signal);
    this.#lastRequestStartedAt = Date.now();
  }
}
