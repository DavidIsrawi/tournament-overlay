import type {
  OverlaySide,
  ScoreAnimationEvent,
} from "../../../shared/overlay-events.ts";
import type { OverlayTemplateProps } from "../../types.ts";
import { SeriesScoreboard } from "../SeriesScoreboard.tsx";
import {
  useScoreboardAnimations,
  type ScorePulse,
} from "./useScoreboardAnimations.ts";
import octagonLogo from "./octagon-logo.png";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./styles.css";

const SUCKER_POSITIONS = [
  [42, 40],
  [57, 47],
  [75, 46],
  [95, 37],
  [114, 27],
  [134, 25],
] as const;

function Score({
  value,
  side,
  event,
}: {
  readonly value: number | null;
  readonly side: OverlaySide;
  readonly event: ScoreAnimationEvent | undefined;
}): ReactNode {
  const [effect, setEffect] = useState<ScoreAnimationEvent | null>(null);
  const clearTimer = useRef<number | null>(null);

  useEffect(() => {
    if (event === undefined) {
      return;
    }
    if (clearTimer.current !== null) {
      window.clearTimeout(clearTimer.current);
    }
    setEffect(event);
    clearTimer.current = window.setTimeout(() => {
      setEffect((current) =>
        current?.sequence === event.sequence ? null : current,
      );
      clearTimer.current = null;
    }, 620);
  }, [event]);

  useEffect(
    () => () => {
      if (clearTimer.current !== null) {
        window.clearTimeout(clearTimer.current);
      }
    },
    [],
  );

  return (
    <div
      key={effect?.sequence ?? "idle"}
      className={`score score-${side} ${effect === null ? "" : "score-changed"}`}
      aria-label="Score"
    >
      {effect === null ? null : (
        <span className="score-effects" aria-hidden="true">
          <span className="score-ring" />
          <span className="score-old">{effect.previousScore}</span>
          <span className="score-particle score-particle-one" />
          <span className="score-particle score-particle-two" />
        </span>
      )}
      <strong>{value ?? "—"}</strong>
    </div>
  );
}

function Helm({
  turn,
  duration,
  easing,
  pulse,
}: {
  readonly turn: number;
  readonly duration: number;
  readonly easing: string;
  readonly pulse: ScorePulse | null;
}): ReactNode {
  const style = {
    "--helm-turn": `${String(turn)}deg`,
    "--helm-duration": `${String(duration)}ms`,
    "--helm-easing": easing,
  } as CSSProperties;

  return (
    <div className="helm-rig">
      <svg
        className="helm"
        viewBox="0 0 140 140"
        style={style}
        aria-hidden="true"
      >
        <g className="helm-wheel">
          <circle className="helm-ring-outer" cx="70" cy="70" r="79" />
          <circle className="helm-ring-sand" cx="70" cy="70" r="75" />
          <circle className="helm-ring-brass" cx="70" cy="70" r="70" />
          <circle className="helm-ring-deep" cx="70" cy="70" r="63" />
          <circle className="helm-ring-inner" cx="70" cy="70" r="59" />
          {Array.from({ length: 8 }, (_, index) => (
            <rect
              className={`helm-bolt ${
                pulse !== null &&
                ((pulse.side === "port" && index === 6) ||
                  (pulse.side === "starboard" && index === 2))
                  ? "helm-bolt-pulse"
                  : ""
              }`}
              x="64.5"
              y="-9"
              width="11"
              height="18"
              rx="3"
              transform={`rotate(${String(index * 45)} 70 70)`}
              key={`${String(index)}-${pulse?.sequence ?? "idle"}`}
            />
          ))}
        </g>
        <image
          className="helm-logo"
          href={octagonLogo}
          x="21"
          y="21"
          width="98"
          height="98"
          preserveAspectRatio="xMidYMid meet"
        />
      </svg>
    </div>
  );
}

export default function OctagonOverlay(props: OverlayTemplateProps): ReactNode {
  const { pulse, rootRef, wheel } = useScoreboardAnimations(props.animationEvents);

  return (
    <SeriesScoreboard
      {...props}
      ref={rootRef}
      className="octagon-template"
      matchArt={
        <svg viewBox="0 0 64 72" aria-hidden="true">
          <circle cx="32" cy="10" r="7" />
          <path d="M32 17v38M18 29h28M12 43c2 15 10 22 20 22s18-7 20-22M12 43l-7 9M12 43l10 2M52 43l7 9M52 43l-10 2" />
        </svg>
      }
      renderScore={(side, value, event) => (
        <Score side={side} value={value} event={event} />
      )}
      crest={
        <>
          <svg className="tentacle" viewBox="0 0 194 66" fill="none" aria-hidden="true">
            <path className="tentacle-outline" d="M34 2C18 19 26 43 58 47C92 51 104 24 130 24C158 24 171 49 150 56" />
            <path className="tentacle-fill" d="M34 2C18 19 26 43 58 47C92 51 104 24 130 24C158 24 171 49 150 56" />
            <g>
              {SUCKER_POSITIONS.map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="2.5" />
              ))}
            </g>
          </svg>
          <Helm {...wheel} pulse={pulse} />
        </>
      }
    />
  );
}
