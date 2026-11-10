import type {
  OverlayAnimationEvent,
  ScoreAnimationEvent,
} from "../../../shared/overlay-events.ts";
import { useEffect, useRef } from "react";
import {
  cancelAnimations,
  runChannelChange,
  runPowerOn,
  runTrackingLine,
} from "./animations.ts";

export function useCrtAnimations(animationEvents: readonly OverlayAnimationEvent[]) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sequence = useRef<Animation[]>([]);
  const tracking = useRef<Animation[]>([]);
  const frame = useRef<number | null>(null);

  const schedule = (run: (root: HTMLElement) => Animation[]): void => {
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
    }
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      if (rootRef.current === null) {
        return;
      }
      cancelAnimations(sequence.current);
      sequence.current = run(rootRef.current);
    });
  };

  useEffect(() => {
    schedule(runPowerOn);
    return () => {
      if (frame.current !== null) {
        window.cancelAnimationFrame(frame.current);
      }
      cancelAnimations(sequence.current);
      cancelAnimations(tracking.current);
    };
  }, []);

  useEffect(() => {
    if (animationEvents.some((event) => event.type === "set.loaded")) {
      schedule(runChannelChange);
      return;
    }
    if (animationEvents.some((event) => event.type === "score.changed") && rootRef.current !== null) {
      cancelAnimations(tracking.current);
      tracking.current = runTrackingLine(rootRef.current);
    }
  }, [animationEvents]);

  return {
    rootRef,
    portScoreEvent: animationEvents.findLast(
      (event): event is ScoreAnimationEvent => event.type === "score.changed" && event.side === "port",
    ),
    starboardScoreEvent: animationEvents.findLast(
      (event): event is ScoreAnimationEvent => event.type === "score.changed" && event.side === "starboard",
    ),
  };
}
