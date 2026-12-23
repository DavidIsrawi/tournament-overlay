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

export class CommandTracker {
  readonly #pending = new Map<string, ClientCommand>();
  #error: CommandError | null = null;
  #connectionMessage: string | null = null;

  public get pending(): readonly PendingCommand[] {
    return [...this.#pending].map(([commandId, command]) => ({ commandId, type: command.type }));
  }

  public get error(): CommandError | null {
    return this.#error;
  }

  public begin(commandId: string, command: ClientCommand): boolean {
    const selecting = command.type === "event.load" || command.type === "phase.select" || command.type === "set.select";
    if (!selecting && [...this.#pending.values()].some((pending) => pending.type === command.type)) {
      return false;
    }
    this.#pending.set(commandId, command);
    const failed = this.#error?.command?.type;
    // Choosing another set abandons the one that failed to go live.
    if (failed === command.type || (failed === "live.take" && selecting)) {
      this.#error = null;
    }
    return true;
  }

  public acknowledge(commandId: string): void {
    const command = this.#pending.get(commandId);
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
    const command = this.#pending.get(commandId);
    if (command === undefined) {
      return;
    }
    this.#pending.delete(commandId);
    // The server publishes a failed bracket load as connection state first, and
    // that notice follows the retries. A failed Go live is always its own problem.
    if (command.type === "live.take" || message !== this.#connectionMessage) {
      this.#error = { code, message, command };
    }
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
    { connection, operator, overlay, autoTake }: Pick<ServerState, "connection" | "operator" | "overlay" | "autoTake">,
  ): void {
    this.#connectionMessage = connection.message;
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
        (command?.type === "event.load" || command?.type === "phase.select" || command?.type === "refresh")) {
      this.#error = null;
    }
  }

  public dismissError(): void {
    this.#error = null;
  }
}
