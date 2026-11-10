import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OverlayPlayer, OverlayView } from "../../../shared/contracts.ts";
import { OVERLAY_TEMPLATES } from "../../../shared/overlay-templates.ts";
import { overlayTemplateRegistry } from "../../registry.ts";
import CrtLegacyOverlay from "./CrtLegacyOverlay.tsx";
import {
  CRT_SCREEN_BOUNDS,
  CRT_SCREEN_PATH,
  LINE_LABELS,
  SMPTE_BARS,
  SMPTE_STRIP_OUTER_TO_INNER,
} from "./signal.ts";

const player: OverlayPlayer = {
  sourceEntrantId: "one",
  displayName: "Cobalt",
  prefix: "CRT",
  score: 2,
  seed: 3,
  pronouns: "he/him",
  social: "@cobalt",
  location: "Lynnwood",
  country: "United States",
  isWinner: false,
};

const view: OverlayView = {
  revision: 1,
  status: "ready",
  setId: "set",
  tournamentName: "CRT Legacy #45",
  eventName: "Melee Singles",
  phaseName: "Top 8",
  roundName: "Winners Semi-Final",
  players: [player, { ...player, sourceEntrantId: "two", displayName: "Trinitron", prefix: null, score: 1, seed: 6 }],
  metadataFields: ["seed", "pronouns"],
};

function render(next: OverlayView, connected = true): string {
  return renderToStaticMarkup(createElement(CrtLegacyOverlay, { view: next, connected, animationEvents: [] }));
}

describe("CRT Legacy scoreboard markup", () => {
  it("shows both input lines with names, OSD scores, round, and channel banner", () => {
    const html = render(view);
    expect(html).toContain('<div class="crt-score-value" aria-label="Score">2</div>');
    expect(html).toContain('<div class="crt-score-value" aria-label="Score">1</div>');
    expect(html).toContain(">Cobalt</strong>");
    expect(html).toContain(">Trinitron</strong>");
    expect(html).toContain('<span class="crt-engrave">Line A</span>');
    expect(html).toContain('<span class="crt-engrave">Line B</span>');
    expect(html.indexOf("crt-line-a")).toBeLessThan(html.indexOf("crt-line-b"));
    expect(html).toContain('<strong title="Winners Semi-Final">Winners Semis</strong>');
    expect(html).toContain('<span title="Top 8">Top 8</span>');
    expect(html).toContain('<span title="CRT Legacy #45">CRT Legacy #45</span>');
    expect(html).toContain('<strong title="Melee Singles">Melee Singles</strong>');
    expect(html).toContain('role="img" aria-label="CRT Legacy"');
    expect(html).not.toContain("crt-osd");
  });

  it("probes the same metadata selection on both mirrored lines", () => {
    const html = render(view);
    expect(html.match(/<b>Seed<\/b>/g)).toHaveLength(2);
    expect(html.match(/>he\/him</g)).toHaveLength(2);
    expect(html).not.toContain("@cobalt");
    expect(html).not.toContain("Lynnwood");
  });

  it("falls back to placeholders while no set is loaded", () => {
    const html = render({
      ...view,
      status: "empty",
      setId: null,
      tournamentName: "",
      eventName: "",
      phaseName: "",
      roundName: "",
      players: [null, null],
    });
    expect(html.match(/title="TBD">TBD<\/strong>/g)).toHaveLength(2);
    expect(html.match(/aria-label="Score">—<\/div>/g)).toHaveLength(2);
    expect(html).toContain(">Waiting for set</strong>");
    expect(html).toContain(">Operator dashboard</span>");
    expect(html).toContain(">Tournament Overlay</span>");
    expect(html).toContain(">No event loaded</strong>");
  });

  it.each([
    [false, "ready", "Server reconnecting"],
    [true, "stale", "Tournament data stale"],
    [true, "error", "Tournament data stale"],
  ] as const)("raises a textual OSD warning when connected=%s and status=%s", (connected, status, label) => {
    const html = render({ ...view, status }, connected);
    expect(html).toContain(`<div class="crt-osd " role="status"><span aria-hidden="true"></span>${label}</div>`);
  });
});

describe("CRT Legacy signal", () => {
  it("uses exact 75% SMPTE bars and runs every lip strip inward to gray", () => {
    expect(SMPTE_BARS).toEqual(["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"]);
    expect(SMPTE_STRIP_OUTER_TO_INNER[0]).toBe("#0000c0");
    expect(SMPTE_STRIP_OUTER_TO_INNER.at(-1)).toBe("#c0c0c0");
    expect(LINE_LABELS).toEqual({ port: "Line A", starboard: "Line B" });
  });

  it("keeps the transition bounds around the mark's screen glass", () => {
    const points = Array.from(CRT_SCREEN_PATH.matchAll(/(\d+) (\d+)/g), (match) => [Number(match[1]), Number(match[2])]);
    const { x, y, width, height } = CRT_SCREEN_BOUNDS;
    for (const [px = 0, py = 0] of points) {
      expect(px).toBeGreaterThanOrEqual(x);
      expect(px).toBeLessThanOrEqual(x + width);
      expect(py).toBeGreaterThanOrEqual(y);
      expect(py).toBeLessThanOrEqual(y + height);
    }
  });

  it("registers as a selectable overlay design", () => {
    expect(OVERLAY_TEMPLATES.find((template) => template.id === "crt-legacy")?.name).toBe("CRT Legacy");
    expect(typeof overlayTemplateRegistry["crt-legacy"].load).toBe("function");
  });
});
