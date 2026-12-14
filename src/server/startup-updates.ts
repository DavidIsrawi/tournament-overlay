import { mkdir, readFile, rmdir, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import {
  APP_VERSION,
  RELEASE_TARGETS,
  updateCheckSchema,
  type ReleaseTarget,
  type UpdateCheck,
  type UpdateStatus,
} from "../shared/app-info.ts";
import { replacePrivateFile } from "./atomic-file.ts";
import { UpdateCheckError } from "./updates.ts";

const DAY_MS = 24 * 60 * 60_000;
const savedUpdatesSchema = z.object({
  enabled: z.boolean(),
  attemptedAt: z.number().int().nullable(),
  target: z.enum(RELEASE_TARGETS).nullable(),
  result: updateCheckSchema.nullable(),
});
type SavedUpdates = z.infer<typeof savedUpdatesSchema>;

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

// Only local read/modify/write operations hold the lock, never a network request.
async function acquireLock(lock: string): Promise<void> {
  await mkdir(dirname(lock), { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      await mkdir(lock, { mode: 0o700 });
      return;
    } catch (error) {
      if (!hasCode(error, "EEXIST")) throw error;
    }
    try {
      // Recover an abandoned lock after an interrupted write.
      if (Date.now() - (await stat(lock)).mtimeMs > 60_000) {
        await rmdir(lock);
      }
    } catch (error) {
      if (!hasCode(error, "ENOENT")) throw error;
    }
    await delay(25);
  }
  throw new Error("Update settings are busy. Try again.");
}

export class StartupUpdates {
  #error: string | null = null;

  public constructor(
    private readonly file: string,
    private readonly target: ReleaseTarget | null,
  ) {}

  public async start(check: () => Promise<UpdateCheck>): Promise<void> {
    try {
      const reserved = await this.#modify((saved) => {
        const now = Date.now();
        if (!saved.enabled || (saved.attemptedAt !== null && now - saved.attemptedAt < DAY_MS)) {
          return null;
        }
        return { ...saved, attemptedAt: now };
      });
      if (reserved) {
        const result = await check();
        await this.recordResult(result);
      }
    } catch (error) {
      this.#error = error instanceof UpdateCheckError
        ? error.message
        : "The automatic update check could not finish. Check for updates manually.";
      throw error;
    }
  }

  public async status(): Promise<Omit<UpdateStatus, "checking">> {
    const { enabled, result } = await this.#read();
    return { enabled, result, error: enabled ? this.#error : null };
  }

  public async setEnabled(enabled: boolean): Promise<void> {
    await this.#modify((saved) => ({ ...saved, enabled, result: enabled ? saved.result : null }));
    this.#error = null;
  }

  public async recordResult(result: UpdateCheck): Promise<void> {
    await this.#modify((saved) => {
      if (!saved.enabled || (saved.result && Date.parse(saved.result.checkedAt) > Date.parse(result.checkedAt))) {
        return null;
      }
      return { ...saved, result };
    });
    this.#error = null;
  }

  async #read(): Promise<SavedUpdates> {
    let content: string;
    try {
      content = await readFile(this.file, "utf8");
    } catch (error) {
      if (!hasCode(error, "ENOENT")) throw error;
      return { enabled: true, attemptedAt: null, target: this.target, result: null };
    }
    const saved = savedUpdatesSchema.parse(JSON.parse(content));
    if (saved.target !== this.target || saved.result?.installedVersion !== APP_VERSION) {
      return { ...saved, target: this.target, result: null };
    }
    return saved;
  }

  async #modify(change: (saved: SavedUpdates) => SavedUpdates | null): Promise<boolean> {
    const lock = `${this.file}.lock`;
    await acquireLock(lock);
    try {
      const next = change(await this.#read());
      if (next === null) return false;
      await replacePrivateFile(this.file, `${JSON.stringify(next, null, 2)}\n`);
      return true;
    } finally {
      await rmdir(lock);
    }
  }
}
