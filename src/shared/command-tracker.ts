import type { ClientCommand, ConnectionState } from "./contracts.ts";

export interface PendingCommand {
  readonly commandId: string;
  readonly type: ClientCommand["type"];
}

export class CommandTracker {
  readonly #pending = new Map<string, ClientCommand>();
  #eventId: string | null = null;
  #eventIdBeforeLoad: string | null = null;
  #error: { readonly message: string; readonly command: ClientCommand | null } | null = null;

  public get pending(): readonly PendingCommand[] {
    return [...this.#pending].map(([commandId, command]) => ({ commandId, type: command.type }));
  }

  public get error() {
    return this.#error;
  }

  public begin(commandId: string, command: ClientCommand): boolean {
    const replaceable = command.type === "event.load" || command.type === "phase.select" || command.type === "set.select";
    if (!replaceable && [...this.#pending.values()].some((pending) => pending.type === command.type)) {
      return false;
    }
    this.#pending.set(commandId, command);
    if (command.type === "event.load") {
      this.#eventIdBeforeLoad = this.#eventId;
    }
    if (this.#error?.command?.type === command.type) {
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

  public fail(commandId: string | null, message: string): void {
    if (commandId === null) {
      this.#error = { message, command: null };
      return;
    }
    const command = this.#pending.get(commandId);
    if (command !== undefined) {
      this.#pending.delete(commandId);
      this.#error = { message, command };
    }
  }

  public disconnect(): void {
    if (this.#pending.size > 0) {
      this.#error = {
        message: "Connection lost before confirmation. Check the synchronized scene before trying again.",
        command: null,
      };
    }
    this.#pending.clear();
  }

  public reconcileBracket(status: ConnectionState["status"], eventId: string | null): void {
    this.#eventId = eventId;
    const type = this.#error?.command?.type;
    // A failed event change leaves the previous bracket fresh, which doesn't resolve the failure.
    const eventChanged = type === "event.load" && eventId !== this.#eventIdBeforeLoad;
    if (status === "fresh" && (eventChanged || type === "phase.select" || type === "refresh")) {
      this.#error = null;
    }
  }

  public dismissError(): void {
    this.#error = null;
  }
}
