import { useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import type { OverlaySide } from "../../../shared/overlay-events.ts";
import type { OverlayTemplateProps } from "../../types.ts";
import { SeriesScoreboard } from "../SeriesScoreboard.tsx";
import { prefersReducedMotion } from "../octagon/animations.ts";
import badge from "./smashbowl-badge.svg";
import "./styles.css";

// A snapshot without an event must not interrupt a chase already in progress.
function useLampChase(sequence: number | undefined) {
  const [active, setActive] = useState<number>();
  useLayoutEffect(() => {
    if (sequence !== undefined && !prefersReducedMotion()) {
      setActive(sequence);
    }
  }, [sequence]);

  // Enabling reduced motion mid-chase cancels the animation instead of ending it.
  const lastLamp = useCallback((element: SVGElement | null) => {
    if (!element) {
      return;
    }
    const finish = () => setActive(undefined);
    element.addEventListener("animationend", finish);
    element.addEventListener("animationcancel", finish);
    return () => {
      element.removeEventListener("animationend", finish);
      element.removeEventListener("animationcancel", finish);
    };
  }, []);
  return { active, lastLamp };
}

function Pin(): ReactNode {
  return (
    <>
      <path
        d="M-7 29Q-15 14-7-3Q-3-13-7-24C-11-39 11-39 7-24Q3-13 7-3Q15 14 7 29Z"
        fill="var(--bowl-cream)"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path d="M-5-16H5V-11H-5ZM-5-8H5L6-4H-6Z" fill="var(--bowl-cherry)" />
      <path d="M-6 7V17" stroke="var(--bowl-gold)" strokeWidth="2" />
    </>
  );
}

function MatchArt({ sequence }: { readonly sequence: number | undefined }): ReactNode {
  const { active, lastLamp } = useLampChase(sequence);
  return (
    <>
      <svg className="smashbowl-pins" viewBox="0 0 50 70" aria-hidden="true">
        <g transform="translate(17 38) rotate(-19) scale(.72)">
          <Pin />
        </g>
        <g transform="translate(32 38) rotate(19) scale(.79)">
          <Pin />
        </g>
        <path d="M11 5L12 11L17 12L12 13L11 19L10 13L5 12L10 11Z" fill="var(--bowl-gold)" />
      </svg>
      <svg className="smashbowl-arrow" viewBox="0 0 256 28" aria-hidden="true">
        <path
          d="M20 10H219V2L244 14L219 27V19H20Z"
          fill="var(--bowl-cherry)"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <g key={active} data-sequence={active}>
          {Array.from({ length: 13 }, (_, index) => (
            <circle
              key={index}
              cx={29 + index * 16}
              cy="14.5"
              r="2.6"
              style={{ animationDelay: `${String(index * 13)}ms` }}
              ref={index === 12 ? lastLamp : undefined}
            />
          ))}
        </g>
      </svg>
    </>
  );
}

function Score({
  side,
  value,
  sequence,
}: {
  readonly side: OverlaySide;
  readonly value: number | null;
  readonly sequence: number | undefined;
}): ReactNode {
  const { active, lastLamp } = useLampChase(sequence);
  const text = String(value ?? "—");
  return (
    <div
      className={`smashbowl-score smashbowl-${side}`}
      aria-label="Score"
      style={{ fontSize: Math.min(45, 68 / text.length) }}
    >
      <strong>{text}</strong>
      <svg
        key={active}
        data-sequence={active}
        viewBox="0 0 72 64"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="64" height="56" rx="5" ref={lastLamp} />
        <circle cx="59" cy="45" r="3.5" />
        <circle cx="59" cy="32" r="3.5" />
        <circle cx="59" cy="19" r="3.5" />
        <path d="M60-15Q61-1 72 1Q61 2 60 17Q59 2 48 1Q59-1 60-15Z" />
      </svg>
    </div>
  );
}

export default function SmashBowlOverlay(props: OverlayTemplateProps): ReactNode {
  // Selecting or restoring an overlay can mount it with the last snapshot's events.
  const [initialSequence] = useState(() => props.animationEvents.at(-1)?.sequence ?? 0);
  const events = props.animationEvents.filter((event) => event.sequence > initialSequence);
  const setEvent = events.findLast((event) => event.type === "set.loaded");
  return (
    <SeriesScoreboard
      {...props}
      key={props.view.setId}
      animationEvents={events}
      className="smashbowl-template"
      matchArt={<MatchArt sequence={setEvent?.sequence} />}
      crest={<img className="smashbowl-badge" src={badge} alt="Smash Bowl" />}
      renderScore={(side, value, event) => (
        <Score
          key={props.view.players[side === "port" ? 0 : 1]?.sourceEntrantId}
          side={side}
          value={value}
          sequence={event?.sequence}
        />
      )}
    />
  );
}
