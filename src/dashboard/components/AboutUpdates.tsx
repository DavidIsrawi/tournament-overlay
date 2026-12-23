import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  APP_VERSION,
  RELEASES_URL,
  appInfoSchema,
  type AppInfo,
} from "../../shared/app-info.ts";
import type { useUpdates } from "../useUpdates.ts";

function installationSteps(platform: string): string {
  switch (platform) {
    case "darwin":
      return "Choose Quit Tournament Overlay from the app or Dock menu. Open the DMG and drag Tournament Overlay into Applications, replacing the old app.";
    case "win32":
      return "Stop Tournament Overlay, then run the new Windows installer. You don't need to uninstall first.";
    case "linux":
      return "Press Ctrl+C in the terminal running Tournament Overlay. Extract the entire archive into a new folder and run ./TournamentOverlay from there.";
    default:
      return "Quit Tournament Overlay and install the complete package for your computer.";
  }
}

export function AboutUpdates({ updates, onClose }: {
  readonly updates: ReturnType<typeof useUpdates>;
  readonly onClose: () => void;
}): ReactNode {
  const { enabled, pending, result, error, settingsError, saveEnabled, check } = updates;
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      try {
        const response = await fetch("/api/app", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) {
          throw new Error("Could not read the installed application version. Restart the application and reload this dashboard.");
        }
        const parsed = appInfoSchema.safeParse(await response.json());
        if (!parsed.success) {
          throw new Error("The server information does not match this dashboard. Install the complete matching release and reload.");
        }
        setInfo(parsed.data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setInfoError(requestError instanceof Error ? requestError.message : "The local server could not be reached.");
        }
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  const platform = info?.target === "macos-arm64" ? "macOS / Apple Silicon"
    : info?.target === "macos-x64" ? "macOS / Intel"
      : info?.target === "windows-x64" ? "Windows / x64"
        : info?.target === "linux-x64" ? "Linux / x64"
          : info === null ? null : `${info.platform} / ${info.architecture}`;

  return (
    <section className="about-panel" aria-labelledby="about-title">
      <div className="about-panel__heading">
        <h2 id="about-title" ref={heading} tabIndex={-1}>About &amp; updates</h2>
        <button type="button" className="button button--small button--quiet" onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="about-panel__facts">
        <div><dt>Installed application</dt><dd>{info === null ? "Reading local version…" : `v${info.version}`}</dd></div>
        <div><dt>Dashboard</dt><dd>v{APP_VERSION}</dd></div>
        {platform !== null && <div><dt>Package platform</dt><dd>{platform}</dd></div>}
      </dl>
      {infoError !== null && <p className="about-panel__error" role="alert">{infoError}</p>}
      {enabled !== null && (
        <label className="about-panel__automatic">
          <input
            className="switch"
            type="checkbox"
            role="switch"
            checked={enabled}
            disabled={pending !== null}
            onChange={(event) => void saveEnabled(event.currentTarget.checked)}
          />
          Check GitHub for updates on startup (at most once every 24 hours)
        </label>
      )}
      {settingsError !== null && <p className="about-panel__error" role="alert">{settingsError}</p>}
      <p>No GitHub account needed. You decide when to download and install updates.</p>
      <div className="about-panel__actions">
        <button
          type="button"
          className="button"
          disabled={pending !== null || info === null}
          onClick={() => void check()}
        >
          {pending === "startup" ? "Loading update status…" : pending === "check" ? "Checking GitHub…" : "Check for updates"}
        </button>
        <a href={RELEASES_URL} target="_blank" rel="noreferrer">All releases</a>
      </div>
      {error !== null && <p className="about-panel__error" role="alert">{error}</p>}
      <div className="about-panel__result" role="status" aria-live="polite" aria-atomic="true">
        {result !== null && (
          <>
            <h3>
              {result.status === "available" ? `Version ${result.latestVersion} is available`
                : result.status === "current" ? "You have the latest stable release"
                  : "This installation is newer than the latest stable release"}
            </h3>
            <p>Last successful check: {new Date(result.checkedAt).toLocaleString()}</p>
          </>
        )}
      </div>
      {result !== null && (
        <div className="about-panel__downloads">
          {result.status === "available" && (
            result.download === null
              ? <p>No matching native package was listed for this runtime. Choose a compatible package on the release page.</p>
              : platform !== null && <a className="button button--load" href={result.download.url}>
                Download for {platform}
              </a>
          )}
          <a href={result.releaseUrl} target="_blank" rel="noreferrer">Release notes</a>
          {result.checksumsUrl !== null && (
            <a href={result.checksumsUrl} target="_blank" rel="noreferrer">SHA-256 checksums</a>
          )}
        </div>
      )}
      <section className="about-panel__upgrade" aria-labelledby="upgrade-title">
        <h3 id="upgrade-title">Upgrade between broadcasts</h3>
        <p>Finish your broadcast first. Closing the dashboard tab does not stop the app.</p>
        {info !== null && <p>{installationSteps(info.platform)}</p>}
        {info?.platform !== "linux" && (
          <p>Using a portable archive? Press Ctrl+C in the console, then extract the entire archive into a new folder. Keep the executable and its public folder together.</p>
        )}
        <p>
          Your API token and operator settings stay in your user configuration
          directory, outside the installation. Reopen the app, reload this dashboard,
          and refresh the OBS browser source. The default OBS URL stays the same.
        </p>
        <p>
          State migrations create a backup before changing the saved format.
          Downgrading may require restoring that backup with the application stopped;
          an older version may not understand newer settings.
        </p>
      </section>
    </section>
  );
}
