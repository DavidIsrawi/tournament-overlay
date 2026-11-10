import { cancelAnimations, prefersReducedMotion } from "../octagon/animations.ts";
import { CRT_SCREEN_BOUNDS, CRT_TIMING, EASE_IN, EASE_OUT } from "./signal.ts";

export { cancelAnimations, prefersReducedMotion };

type Collector = (animation: Animation | null) => void;

function collector(): { readonly animations: Animation[]; readonly add: Collector } {
  const animations: Animation[] = [];
  return {
    animations,
    add: (animation) => {
      if (animation !== null) {
        animations.push(animation);
      }
    },
  };
}

function animate(
  element: Element | null,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation | null {
  if (element === null) {
    return null;
  }
  for (const animation of element.getAnimations()) {
    animation.cancel();
  }
  return element.animate(keyframes, options);
}

function each(root: ParentNode, selector: string): Element[] {
  return Array.from(root.querySelectorAll(selector));
}

function fadeIn(add: Collector, root: ParentNode, selector: string, duration: number, delay = 0): void {
  for (const element of each(root, selector)) {
    add(animate(element, [{ opacity: 0 }, { opacity: 1 }], { duration, delay, easing: EASE_OUT, fill: "backwards" }));
  }
}

function staggerChips(add: Collector, root: ParentNode, delay: number): void {
  for (const row of each(root, ".crt-legacy-template .chips")) {
    for (const [index, chip] of Array.from(row.querySelectorAll(".chip")).entries()) {
      add(animate(chip, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 200,
        delay: delay + index * 50,
        fill: "backwards",
      }));
    }
  }
}

/** Collapse-to-line warm-up: the glass opens horizontally, then vertically. */
function rasterOpen(add: Collector, element: Element | null, delay: number): void {
  add(animate(element, [
    { transform: "scale(0, 0.03)", filter: "brightness(1.8)" },
    { transform: "scale(1, 0.03)", filter: "brightness(1.8)", offset: 0.44 },
    { transform: "scale(1, 1)", filter: "brightness(1)" },
  ], { duration: 320, delay, easing: EASE_OUT, fill: "backwards" }));
}

function rasterGlow(add: Collector, element: Element | null, delay: number): void {
  add(animate(element, [
    { opacity: 1 },
    { opacity: 1, offset: 0.44 },
    { opacity: 0 },
  ], { duration: 320, delay, easing: EASE_OUT, fill: "backwards" }));
}

export function runPowerOn(root: HTMLElement): Animation[] {
  const { animations, add } = collector();
  if (prefersReducedMotion()) {
    fadeIn(add, root, ".crt-power", CRT_TIMING.reduced);
    return animations;
  }

  fadeIn(add, root, ".crt-line", 120);
  fadeIn(add, root, ".crt-readout", 120, 80);
  fadeIn(add, root, ".crt-set", 120, 60);
  for (const tube of each(root, ".crt-line .crt-tube")) {
    rasterOpen(add, tube, 100);
    rasterGlow(add, tube.querySelector(".crt-raster"), 100);
  }
  for (const tube of each(root, ".crt-readout .crt-tube")) {
    rasterOpen(add, tube, 180);
    rasterGlow(add, tube.querySelector(".crt-raster"), 180);
  }
  setRaster(add, root.querySelector(".crt-set-raster"), 160);
  staggerChips(add, root, 300);
  return animations;
}

export function runChannelChange(root: HTMLElement): Animation[] {
  const { animations, add } = collector();
  if (prefersReducedMotion()) {
    for (const selector of [".crt-line .crt-tube-content", ".crt-score-value", ".crt-readout-text", ".crt-legacy-template .chip"]) {
      fadeIn(add, root, selector, CRT_TIMING.reduced);
    }
    return animations;
  }

  for (const content of each(root, ".crt-line .crt-tube-content, .crt-score-value")) {
    add(animate(content, [
      { transform: "translateY(0)", opacity: 0, easing: "steps(3, end)" },
      { transform: "translateY(-10px)", opacity: 0.45, offset: 0.33, easing: EASE_IN },
      { transform: "translateY(10px)", opacity: 0, offset: 0.55, easing: EASE_OUT },
      { transform: "translateY(0)", opacity: 1 },
    ], { duration: 260, fill: "backwards" }));
  }
  for (const snow of each(root, ".crt-line .crt-snow")) {
    add(animate(snow, [
      { opacity: 0, backgroundPosition: "0 0" },
      { opacity: 0.3, backgroundPosition: "-37px 21px", offset: 0.2 },
      { opacity: 0.3, backgroundPosition: "53px -44px", offset: 0.6 },
      { opacity: 0, backgroundPosition: "-11px 63px" },
    ], { duration: 120, easing: "steps(3, end)" }));
  }
  add(animate(root.querySelector(".crt-set-snow"), [
    { opacity: 0, transform: "translate(0, 0)" },
    { opacity: 0.7, transform: "translate(-23px, 17px)", offset: 0.4 },
    { opacity: 0, transform: "translate(31px, -9px)" },
  ], { duration: 120, easing: "steps(3, end)" }));
  add(animate(root.querySelector(".crt-set-card"), [
    { opacity: 0 },
    { opacity: 1, offset: 0.12 },
    { opacity: 1, offset: 0.88 },
    { opacity: 0 },
  ], { duration: 300, delay: 60, easing: "steps(2, end)" }));
  fadeIn(add, root, ".crt-readout-text", 200);
  staggerChips(add, root, 160);
  return animations;
}

/** One tracking band sweeps down the mark's glass when either line scores. */
export function runTrackingLine(root: HTMLElement): Animation[] {
  const { animations, add } = collector();
  if (prefersReducedMotion()) {
    return animations;
  }
  add(animate(root.querySelector(".crt-set-tracking"), [
    { transform: "translateY(0)", opacity: 0.85 },
    { transform: `translateY(${String(CRT_SCREEN_BOUNDS.height)}px)`, opacity: 0.2 },
  ], { duration: CRT_TIMING.pulse, easing: EASE_OUT }));
  return animations;
}

/** Reduced-motion score acknowledgement: the LED lights and the bloom fades in place. */
export function runReducedScore(line: HTMLElement): Animation[] {
  const { animations, add } = collector();
  const side = getComputedStyle(line).getPropertyValue("--crt-side").trim();
  add(animate(line.querySelector(".crt-score-value"), [
    { textShadow: `0 0 16px ${side}`, filter: "brightness(1.4)" },
    { textShadow: "0 0 0 transparent", filter: "brightness(1)" },
  ], { duration: CRT_TIMING.reduced, easing: EASE_OUT }));
  add(animate(line.querySelector(".crt-led"), [
    { filter: "brightness(1.7)", boxShadow: `0 0 0 1px #f3f0ff, 0 0 10px 2px ${side}` },
    { filter: "brightness(0.8)", boxShadow: "0 0 0 1px #e6eaff, 0 0 0 0 transparent" },
  ], { duration: CRT_TIMING.reduced, easing: EASE_OUT }));
  return animations;
}

/** The mark's warm-up: a phosphor line opens across the glass, then fades to the picture. */
function setRaster(add: Collector, element: Element | null, delay: number): void {
  add(animate(element, [
    { transform: "scale(0, 0.03)", opacity: 1 },
    { transform: "scale(1, 0.03)", opacity: 1, offset: 0.44 },
    { transform: "scale(1, 1)", opacity: 0.9, offset: 0.75 },
    { transform: "scale(1, 1)", opacity: 0 },
  ], { duration: 320, delay, easing: EASE_OUT, fill: "backwards" }));
}
