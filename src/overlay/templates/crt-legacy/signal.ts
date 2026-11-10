import type { OverlaySide } from "../../../shared/overlay-events.ts";

/** SMPTE EG 1-1990 75% bars, left to right. */
export const SMPTE_BARS = [
  "#c0c0c0",
  "#c0c000",
  "#00c0c0",
  "#00c000",
  "#c000c0",
  "#c00000",
  "#0000c0",
] as const;

export const SMPTE_CASTELLATIONS = [
  "#0000c0",
  "#131313",
  "#c000c0",
  "#131313",
  "#00c0c0",
  "#131313",
  "#c0c0c0",
] as const;

export const SMPTE_PLUGE = ["#00214c", "#ffffff", "#32006a", "#131313"] as const;

export const LINE_LABELS: Record<OverlaySide, string> = {
  port: "Line A",
  starboard: "Line B",
};

/**
 * Lip strip bars ordered from a chassis's outer end to its inner end, so both
 * gray ends meet at the center set and the score sync pulse travels inward.
 */
export const SMPTE_STRIP_OUTER_TO_INNER: readonly string[] = [...SMPTE_BARS].reverse();

/** The glass of the CRT Legacy mark, in its 512×512 viewBox. */
export const CRT_SCREEN_PATH =
  "M104 92 Q256 80 408 92 Q422 214 408 336 Q256 348 104 336 Q90 214 104 92 Z";

export const CRT_SCREEN_BOUNDS = { x: 90, y: 80, width: 332, height: 268 } as const;

export const CRT_TIMING = {
  powerOn: 420,
  channelChange: 360,
  score: 620,
  pulse: 360,
  reduced: 180,
} as const;

export const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
export const EASE_IN = "cubic-bezier(0.7, 0, 0.84, 0)";
