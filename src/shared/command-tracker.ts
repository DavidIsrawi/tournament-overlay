import type { ClientCommand, ServerState } from "./contracts.ts";

export interface PendingCommand {
  readonly commandId: string;
  readonly type: ClientCommand["type"];
}

export interface CommandError {
  readonly code: string;
  readonly message: string;
  readonly command: ClientCommand | null;
}

interface TrackedCommand {
  readonly command: ClientCommand;
  readonly previousFailureAt: string | null;
}

export class CommandTracker {
  readonly #pending = new Map<string, TrackedCommand>();
  #error: CommandError | null = null;
  #connection: ServerState["connection"] | null = null;
  #eventId: string | null = null;
  #eventIdBeforeLoad: string | null = null;

  public get pending(): readonly PendingCommand[] {
    return [...this.#pending].map(([commandId, { command }]) => ({ commandId, type: command.type }));
  }

  public get error(): CommandError | null {
    return this.#error;
  }

  public begin(commandId: string, command: ClientCommand): boolean {
    const selecting = command.type === "event.load" || command.type === "phase.select" || command.type === "set.select";
    if (!selecting && [...this.#pending.values()].some((pending) => pending.command.type === command.type)) {
      return false;
    }
    this.#pending.set(commandId, { command, previousFailureAt: this.#connection?.failure?.failedAt ?? null });
    if (command.type === "event.load") {
      this.#eventIdBeforeLoad = this.#eventId;
    }
    const failed = this.#error?.command?.type;
    // Choosing another set abandons the one that failed to go live.
    if (failed === command.type || (failed === "live.take" && selecting)) {
      this.#error = null;
    }
    return true;
  }

  public acknowledge(commandId: string): void {
    const command = this.#pending.get(commandId)?.command;
    if (command !== undefined && this.#error?.command?.type === command.type) {
      this.#error = null;
    }
    this.#pending.delete(commandId);
  }

  public fail(commandId: string | null, message: string, code = "command_failed"): void {
    if (commandId === null) {
      this.#error = { code, message, command: null };
      return;
    }
    const pending = this.#pending.get(commandId);
    if (pending === undefined) {
      return;
    }
    this.#pending.delete(commandId);
    if (!this.#reportedByConnection(pending, message)) {
      this.#error = { code, message, command: pending.command };
    }
  }

  // The server publishes a failed bracket load as connection state first, and
  // that notice follows the retries. An older failure can have the same text.
  // Failed settings block every command, so that one notice covers them all.
  #reportedByConnection({ command, previousFailureAt }: TrackedCommand, message: string): boolean {
    const failure = this.#connection?.failure;
    return command.type !== "live.take" && message === this.#connection?.message && failure != null &&
      (failure.failedAt !== previousFailureAt || failure.action === "restore_settings");
  }

  public disconnect(): void {
    if (this.#pending.size > 0) {
      this.#error = {
        code: "connection_lost",
        message: "The server disconnected before confirming your last action. Check what's on air before trying again.",
        command: null,
      };
    }
    this.#pending.clear();
  }

  public reconcile(
    { connection, event, operator, overlay, autoTake }:
      Pick<ServerState, "connection" | "event" | "operator" | "overlay" | "autoTake">,
  ): void {
    this.#connection = connection;
    this.#eventId = event?.id ?? null;
    const command = this.#error?.command;
    if (command?.type === "live.take") {
      const onAir = operator.presentation.overlayVisible && overlay.setId === command.setId;
      const queued = autoTake !== null && autoTake.status !== "error" &&
        autoTake.eventId === command.eventId && autoTake.setId === command.setId;
      // A failed save is reported after its set goes on air, so that doesn't resolve it.
      if (this.#error?.code !== "persistence_failed" && (onAir || queued)) {
        this.#error = null;
      }
    } else if (connection.status === "fresh" &&
        (command?.type === "phase.select" || command?.type === "refresh" ||
          // The current event staying fresh doesn't mean the new one loaded.
          (command?.type === "event.load" && this.#eventId !== this.#eventIdBeforeLoad))) {
      this.#error = null;
    }
  }

  public dismissError(): void {
    this.#error = null;
  }
}
