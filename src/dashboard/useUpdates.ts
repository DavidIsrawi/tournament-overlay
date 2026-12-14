import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { updateCheckSchema, updateStatusSchema, type UpdateCheck, type UpdateStatus } from "../shared/app-info.ts";

const errorSchema = z.object({ error: z.string() });

async function readStatus(signal: AbortSignal, wait: boolean): Promise<UpdateStatus> {
  const response = await fetch(wait ? "/api/updates?wait=true" : "/api/updates", { signal, cache: "no-store" });
  if (!response.ok) {
    throw new Error("Update settings are unavailable. You can still check manually.");
  }
  const parsed = updateStatusSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("The update settings could not be read. Reload the dashboard.");
  }
  return parsed.data;
}

export function useUpdates(serverStartedAt: string | undefined) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [result, setResult] = useState<UpdateCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [pending, setPending] = useState<"startup" | "check" | "save" | null>("startup");
  const background = useRef<AbortController | null>(null);

  useEffect(() => {
    if (serverStartedAt === undefined) return;
    const controller = new AbortController();
    background.current = controller;
    const { signal } = controller;
    setPending("startup");
    setSettingsError(null);
    const show = (status: UpdateStatus): void => {
      setEnabled(status.enabled);
      setResult(status.result);
      setError(status.error);
    };
    const load = async (): Promise<void> => {
      try {
        const status = await readStatus(signal, false);
        if (signal.aborted) return;
        show(status);
        setPending(null);
        if (status.checking && status.enabled) {
          const refreshed = await readStatus(signal, true);
          if (!signal.aborted) show(refreshed);
        }
      } catch (requestError) {
        if (!signal.aborted) {
          setPending(null);
          setSettingsError(requestError instanceof Error ? requestError.message : "The local server could not be reached.");
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [serverStartedAt]);

  const saveEnabled = async (next: boolean): Promise<void> => {
    setPending("save");
    setSettingsError(null);
    try {
      const response = await fetch("/api/settings/updates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!response.ok) {
        throw new Error("Could not save the update preference. Try again.");
      }
      background.current?.abort();
      setEnabled(next);
      if (!next) setResult(null);
      setError(null);
    } catch (requestError) {
      setSettingsError(requestError instanceof Error ? requestError.message : "The local server could not be reached.");
    } finally {
      setPending(null);
    }
  };

  const check = async (): Promise<void> => {
    background.current?.abort();
    setPending("check");
    setError(null);
    try {
      const response = await fetch("/api/updates/check", { method: "POST", cache: "no-store" });
      const input: unknown = await response.json();
      if (!response.ok) {
        const parsed = errorSchema.safeParse(input);
        throw new Error(parsed.success ? parsed.data.error : "Updates could not be checked. Try again later.");
      }
      const parsed = updateCheckSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error("The update information could not be read. Open the releases page instead.");
      }
      setResult(parsed.data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Updates could not be checked.");
    } finally {
      setPending(null);
    }
  };

  return { enabled, result, error, settingsError, pending, saveEnabled, check };
}
