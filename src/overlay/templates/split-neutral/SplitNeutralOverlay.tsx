import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { OverlaySide, ScoreAnimationEvent } from "../../../shared/overlay-events.ts";
import type { OverlayTemplateProps } from "../../types.ts";
import { SeriesScoreboard } from "../SeriesScoreboard.tsx";
import { cancelAnimations, prefersReducedMotion, SET_EASE } from "../octagon/animations.ts";
import comet from "./comet.svg";
import crest from "./crest.svg";
import "./styles.css";

function PlateArt(): ReactNode {
  return (
    <svg className="sn-plate-art" viewBox="0 0 500 68" aria-hidden="true">
      <path d="M19 0H494Q500 0 500 6V49L481 68H6Q0 68 0 62V19Z" fill="var(--sn-ink)" />
      <path d="M4 21 21 4H463L449 60H8Q4 60 4 56Z" fill="var(--sn-panel)" stroke="currentColor" strokeWidth="2" />
      <path d="M5 23 22 5H172L99 9 128 10 47 13 30 18 54 17 5 34Z M42 57H420L424 50 335 54 352 51Z" fill="#344673" />
      <path d="M5 22 21 6H85L36 12 59 14 6 23Z M5 31 41 18 5 39Z M6 50 22 35 6 42Z M6 53 31 49 18 55 46 58H6Z M391 56 425 9 416 34 433 7 426 58Z" fill="currentColor" />
      <g transform="translate(428 1)">
        <path d="M10 0H72V65H0V12Z" fill="var(--sn-ink)" />
        <path d="M12 4H72V61H4V15Z" fill="var(--sn-bevel)" />
        <path d="M12 4H72V55H4V14Z" fill="var(--sn-face)" />
        <path d="M5 30 18 6H67L55 11H18Z M6 53 25 47 18 53Z" fill="var(--sn-cream)" />
      </g>
    </svg>
  );
}

function Impact({ onComplete }: { readonly onComplete: () => void }): ReactNode {
  // Changing the motion preference cancels the CSS animation without an end event.
  const flare = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const node = flare.current;
    node?.addEventListener("animationcancel", onComplete);
    return () => node?.removeEventListener("animationcancel", onComplete);
  }, [onComplete]);

  return (
    <svg className="sn-impact" viewBox="0 0 72 59" aria-hidden="true">
      <g className="sn-spark">
        <path d="M126 -38Q64 -37 36 0Q54 -30 77 -37L67 -38 94 -41 83 -44Z" fill="#f95a11" />
        <path d="M114 -38Q56 -32 36 0Q54 -36 114 -38" fill="#ffe054" />
        <path d="M36 -12 39 -3 46 0 39 3 36 12 33 3 26 0 33 -3Z" fill="var(--sn-cream)" />
      </g>
      <g ref={flare} className="sn-flare" onAnimationEnd={onComplete}>
        <path d="M36 -11 52 -30 46 -9 71 -15 53 -2 69 8 45 5 51 26 35 9 22 20 24 6 1 11 17 -4 7 -18 30 -10 24 -32Z" fill="#ff8120" />
        <path d="M38 -9 52 -18 45 -6 62 -4 45 2 44 16 35 7 23 13 26 3 9 -3 28 -6 27 -23Z" fill="#ffe37a" />
        <path d="M40 -30Q38 -6 61 3Q38 0 31 23Q34 0 10 -6Q34 -3 40 -30" fill="var(--sn-cream)" />
        <path d="M-4 34Q-9 -7 22 -6Q-13 -16 -4 34 M-13 7 -31 1 -15 13Z M-17 45 -35 54 -12 49Z M27 70 13 87 31 73Z M50 65 58 83 55 68Z" fill="#ffad2d" />
      </g>
    </svg>
  );
}

function scoreSize(value: number | null): number {
  return Math.min(44, 74 / String(value ?? "—").length);
}

function Score({
  value,
  event,
}: {
  readonly value: number | null;
  readonly event: ScoreAnimationEvent | undefined;
}): ReactNode {
  const [impact, setImpact] = useState<ScoreAnimationEvent>();
  useLayoutEffect(() => {
    if (event && !prefersReducedMotion()) {
      setImpact(event);
    }
  }, [event]);

  return (
    <>
      <PlateArt />
      <div
        className="sn-score"
        aria-label="Score"
        data-value={value}
        style={{ fontSize: scoreSize(value) }}
      >
        {impact && (
          <div key={impact.sequence} className="sn-change" aria-hidden="true">
            <span data-value={impact.previousScore} style={{ fontSize: scoreSize(impact.previousScore) }}>
              {impact.previousScore}
            </span>
            <Impact onComplete={() => setImpact(undefined)} />
          </div>
        )}
        <strong key={impact ? `digit-${String(impact.sequence)}` : "idle"}>{value ?? "—"}</strong>
      </div>
    </>
  );
}

export default function SplitNeutralOverlay(props: OverlayTemplateProps): ReactNode {
  const root = useRef<HTMLDivElement>(null);
  // A newly selected or unhidden theme can receive the previous snapshot's events.
  const [initialSequence] = useState(() => props.animationEvents.at(-1)?.sequence ?? 0);
  const setEvent = props.animationEvents.findLast((event) => event.type === "set.loaded");

  useLayoutEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stopEntrance = (): void => {
      if (motion.matches) {
        root.current?.querySelectorAll(".series-player").forEach((player) => {
          cancelAnimations(player.getAnimations());
        });
      }
    };
    motion.addEventListener("change", stopEntrance);
    return () => motion.removeEventListener("change", stopEntrance);
  }, []);

  useLayoutEffect(() => {
    if (!setEvent || setEvent.sequence <= initialSequence || prefersReducedMotion()) {
      return;
    }
    root.current?.querySelectorAll(".series-player").forEach((player) => {
      const offset = player.classList.contains("series-port") ? -16 : 16;
      player.animate?.(
        [{ transform: `translateX(${String(offset)}px)` }, { transform: "translateX(0)" }],
        { duration: 220, easing: SET_EASE },
      );
    });
  }, [setEvent, initialSequence]);

  function renderScore(
    side: OverlaySide,
    value: number | null,
    event: ScoreAnimationEvent | undefined,
  ): ReactNode {
    const player = props.view.players[side === "port" ? 0 : 1];
    return (
      <Score
        key={player?.sourceEntrantId}
        value={value}
        event={event && event.sequence > initialSequence ? event : undefined}
      />
    );
  }

  return (
    <SeriesScoreboard
      {...props}
      ref={root}
      key={props.view.setId}
      className="split-neutral-template"
      renderScore={renderScore}
      matchArt={<img className="sn-comet" src={comet} alt="" />}
      crest={<img className="sn-crest" src={crest} alt="Split Neutral" />}
    />
  );
}
