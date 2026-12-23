import { ProviderError } from "../providers/index.ts";
import type { BracketConnectionState } from "../shared/contracts.ts";

export const IDLE_CONNECTION: BracketConnectionState = {
  status: "idle",
  message: null,
  lastUpdatedAt: null,
  nextPollAt: null,
  failureCount: 0,
  failure: null,
};

export function requestMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The provider request failed.";
}

// Connection state and the failed command must share one message, or the
// dashboard can't tell that both describe the same failure.
export function asProviderError(error: unknown): ProviderError {
  return error instanceof ProviderError ? error : new ProviderError(
    "provider_request_failed",
    error instanceof Error
      ? `Provider request failed: ${error.message}`
      : "Provider request failed with an unknown error.",
    { cause: error },
  );
}

export function retryDelay(interval: number, failures: number): number {
  return Math.min(interval * 2 ** Math.min(failures, 10), 120_000);
}

export function canRetry(error: unknown): boolean {
  return !(error instanceof ProviderError) || ![
    "missing_token",
    "invalid_event",
    "unknown_provider",
    "event_not_found",
    "set_not_found",
    "phase_group_not_found",
    "persistence_failed",
  ].includes(error.code);
}
