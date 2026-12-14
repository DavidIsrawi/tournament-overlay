import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ProviderRegistry,
  type TournamentDataProvider,
} from "../providers/index.ts";
import { buildApp } from "./app.ts";
import { AtomicOperatorStateStore } from "./persistence.ts";
import { TournamentService } from "./service.ts";
import { APP_VERSION, RELEASES_URL, type UpdateCheck } from "../shared/app-info.ts";
import { PROTOCOL_VERSION } from "../shared/contracts.ts";
import { describeRelease, UpdateCheckError } from "./updates.ts";

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

function createService(directory: string): TournamentService {
  const provider: TournamentDataProvider = {
    descriptor: { id: "startgg", name: "StartGG", configured: false },
    loadEvent: () => Promise.reject(new Error("Not configured")),
    loadPhaseGroupSets: () => Promise.reject(new Error("Not configured")),
    loadSet: () => Promise.reject(new Error("Not configured")),
  };
  return new TournamentService(
    new ProviderRegistry([provider]),
    new AtomicOperatorStateStore(join(directory, "state.json")),
    120_000,
  );
}

describe("credential settings API", () => {
  it("saves a token without returning it to the browser", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-app-"));
    directories.push(directory);
    const service = createService(directory);
    const saveStartGgToken = vi.fn<(token: string) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const app = await buildApp(service, join(directory, "public"), {
      saveStartGgToken,
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/settings/startgg-token",
      payload: { token: "  private-token  " },
    });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect(saveStartGgToken).toHaveBeenCalledWith("private-token");
    await app.close();
    service.close();
  });

  it("rejects an empty token", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-app-"));
    directories.push(directory);
    const service = createService(directory);
    const app = await buildApp(service, join(directory, "public"), {
      saveStartGgToken: () => Promise.resolve(),
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/settings/startgg-token",
      payload: { token: " " },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: "Enter a valid StartGG API token.",
    });
    await app.close();
    service.close();
  });
});

describe("application update API", () => {
  async function launch(directory: string, checkForUpdates: () => Promise<UpdateCheck>) {
    const service = createService(directory);
    const app = await buildApp(service, join(directory, "public"), undefined, {
      updateFile: join(directory, "updates.json"),
      checkForUpdates,
    });
    await app.listen({ host: "127.0.0.1", port: 0 });
    return {
      app,
      service,
      close: async () => {
        service.close();
        await app.close();
      },
    };
  }

  it("checks in the background, reuses the result on restart, and respects opt-out without disabling manual checks", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-update-api-"));
    directories.push(directory);
    const result = describeRelease({
      tag_name: "v99.0.0", html_url: `${RELEASES_URL}/tag/v99.0.0`,
      draft: false, prerelease: false, assets: [],
    }, APP_VERSION, null, new Date().toISOString());
    const pending = Promise.withResolvers<UpdateCheck>();
    const check = vi.fn(() => pending.promise);
    const first = await launch(directory, check);
    try {
      await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());
      const revision = first.service.getState().revision;
      expect((await first.app.inject("/api/health")).statusCode).toBe(200);
      const initial = await first.app.inject("/api/updates");
      expect(initial.json()).toEqual({ checking: true, enabled: true, result: null, error: null });
      const completed = first.app.inject("/api/updates?wait=true");
      pending.resolve(result);
      const status = await completed;
      expect(status.headers["cache-control"]).toBe("no-store");
      expect(status.json()).toEqual({ checking: false, enabled: true, result, error: null });
      expect(first.service.getState().revision).toBe(revision);
    } finally {
      pending.resolve(result);
      await first.close();
    }

    const second = await launch(directory, check);
    try {
      expect((await second.app.inject("/api/updates?wait=true")).json()).toMatchObject({ result });
      expect(check).toHaveBeenCalledOnce();
      const url = "/api/settings/updates";
      expect((await second.app.inject({ method: "POST", url, payload: { enabled: "false" } })).statusCode).toBe(400);
      expect((await second.app.inject({ method: "POST", url, payload: { enabled: false } })).statusCode).toBe(204);
    } finally {
      await second.close();
    }

    const third = await launch(directory, check);
    try {
      expect((await third.app.inject("/api/updates?wait=true")).json()).toEqual({
        checking: false, enabled: false, result: null, error: null,
      });
      expect(check).toHaveBeenCalledOnce();
      expect((await third.app.inject({ method: "POST", url: "/api/updates/check" })).json()).toEqual(result);
      expect(check).toHaveBeenCalledTimes(2);
    } finally {
      await third.close();
    }
  });

  it("allows opting out while GitHub is pending and ignores the late result", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-update-api-"));
    directories.push(directory);
    const pending = Promise.withResolvers<UpdateCheck>();
    const check = vi.fn(() => pending.promise);
    const server = await launch(directory, check);
    try {
      await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());
      const response = await server.app.inject({
        method: "POST", url: "/api/settings/updates", payload: { enabled: false },
      });
      expect(response.statusCode).toBe(204);
      pending.resolve(describeRelease({
        tag_name: "v99.0.0", html_url: `${RELEASES_URL}/tag/v99.0.0`,
        draft: false, prerelease: false, assets: [],
      }, APP_VERSION, null, new Date().toISOString()));
      expect((await server.app.inject("/api/updates?wait=true")).json()).toEqual({
        checking: false, enabled: false, result: null, error: null,
      });
    } finally {
      pending.reject(new UpdateCheckError("Stopped"));
      await server.close();
    }
  });

  it("keeps a broken settings file from enabling external checks or blocking the dashboard", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-update-api-"));
    directories.push(directory);
    const file = join(directory, "updates.json");
    await writeFile(file, "invalid");
    const check = vi.fn<() => Promise<UpdateCheck>>();
    const server = await launch(directory, check);
    try {
      expect((await server.app.inject("/api/updates?wait=true")).statusCode).toBe(500);
      expect((await server.app.inject("/api/app")).statusCode).toBe(200);
      expect(check).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it("exposes the bundled version and health without triggering extra checks", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-update-api-"));
    directories.push(directory);
    const service = createService(directory);
    const checkForUpdates = vi.fn(() => Promise.reject(new UpdateCheckError("Offline")));
    const app = await buildApp(service, join(directory, "public"), undefined, { checkForUpdates });
    try {
      const info = await app.inject("/api/app");
      expect(info.statusCode).toBe(200);
      expect(info.json()).toMatchObject({
        version: APP_VERSION, protocolVersion: PROTOCOL_VERSION, platform: process.platform, architecture: process.arch,
      });
      expect(info.headers["cache-control"]).toBe("no-store");
      await app.inject("/api/health");
      expect(checkForUpdates).not.toHaveBeenCalled();
      const revision = service.getState().revision;
      const failure = await app.inject({ method: "POST", url: "/api/updates/check" });
      expect(failure.statusCode).toBe(502);
      expect(failure.json()).toEqual({ error: "Offline" });
      expect(checkForUpdates).toHaveBeenCalledTimes(1);
      expect(service.getState().revision).toBe(revision);
      expect((await app.inject("/api/health")).statusCode).toBe(200);
    } finally {
      service.close();
      await app.close();
    }
  });

  it("returns release details on an explicit check", async () => {
    const directory = await mkdtemp(join(tmpdir(), "overlay-update-api-"));
    directories.push(directory);
    const service = createService(directory);
    const result = describeRelease({
      tag_name: "v0.4.0", html_url: "https://github.com/DavidIsrawi/tournament-overlay/releases/tag/v0.4.0",
      draft: false, prerelease: false, assets: [],
    }, APP_VERSION, null, "2026-09-06T00:00:00.000Z");
    const app = await buildApp(service, join(directory, "public"), undefined, {
      checkForUpdates: () => Promise.resolve(result),
    });
    try {
      const response = await app.inject({ method: "POST", url: "/api/updates/check" });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(result);
      expect(response.headers["cache-control"]).toBe("no-store");
    } finally {
      service.close();
      await app.close();
    }
  });
});
