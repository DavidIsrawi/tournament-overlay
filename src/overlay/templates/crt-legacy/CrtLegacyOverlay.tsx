/*
  THESIS: The scoreboard is the CRT Legacy set switching inputs; a point lights its line, a new set changes the channel.
  OWN-WORLD: Cobalt monitor chassis, engraved LINE A/B labels, tube-black glass, magenta A, cyan B, SMPTE bars as signal trim.
  STORY: Viewers read names, scores, and round at a glance and recognize the event's own TV at center.
  FIRST VIEWPORT: Two chassis plates in the top band, the CRT Legacy mark between them, round readout top-left, channel banner bottom-left.
  FORM: Read mode; "Line A / Line B" from the v2.1 impeccable proposal, degraded roll with no challengers.
*/
import type { OverlayPlayer, OverlayView } from "../../../shared/contracts.ts";
import type { OverlayMetadataField } from "../../../shared/overlay-metadata.ts";
import type { OverlaySide, ScoreAnimationEvent } from "../../../shared/overlay-events.ts";
import { overlayFreshnessLabel } from "../../helpers.ts";
import type { OverlayTemplateProps } from "../../types.ts";
import { PlayerMetadata, PlayerName } from "../octagon/PlayerDetails.tsx";
import { abbreviateRoundName } from "../octagon/readability.ts";
import { prefersReducedMotion, runReducedScore } from "./animations.ts";
import logo from "./crt-legacy-logo.svg";
import {
  CRT_SCREEN_BOUNDS,
  CRT_SCREEN_PATH,
  CRT_TIMING,
  LINE_LABELS,
  SMPTE_BARS,
  SMPTE_CASTELLATIONS,
  SMPTE_PLUGE,
  SMPTE_STRIP_OUTER_TO_INNER,
} from "./signal.ts";
import snow from "./snow.png";
import { useCrtAnimations } from "./useCrtAnimations.ts";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./styles.css";

function useActiveEvent(
  event: ScoreAnimationEvent | undefined,
  duration: number,
): ScoreAnimationEvent | null {
  const [active, setActive] = useState<ScoreAnimationEvent | null>(null);

  useEffect(() => {
    if (event === undefined) {
      return;
    }
    setActive(event);
    const timer = window.setTimeout(() => {
      setActive((current) => (current?.sequence === event.sequence ? null : current));
    }, duration);
    return () => window.clearTimeout(timer);
  }, [event, duration]);

  return active;
}

function barStyle(color: string, index: number): CSSProperties {
  return { "--bar": color, "--i": index } as CSSProperties;
}

function SmpteStrip({ pulse }: { readonly pulse: ScoreAnimationEvent | null }): ReactNode {
  return (
    <span
      className={`crt-strip ${pulse === null ? "" : "crt-strip-pulse"}`}
      key={pulse?.sequence ?? "idle"}
      aria-hidden="true"
    >
      {SMPTE_STRIP_OUTER_TO_INNER.map((color, index) => (
        <i key={color} style={barStyle(color, index)} />
      ))}
    </span>
  );
}

function Score({
  value,
  effect,
}: {
  readonly value: number | null;
  readonly effect: ScoreAnimationEvent | null;
}): ReactNode {
  return (
    <div
      className={`crt-score ${effect === null ? "" : "crt-score-changed"}`}
      key={effect?.sequence ?? "idle"}
    >
      {effect === null ? null : (
        <span className="crt-score-effects" aria-hidden="true">
          <span className="crt-ghost crt-ghost-a">{effect.previousScore}</span>
          <span className="crt-ghost crt-ghost-b">{effect.previousScore}</span>
          <span className="crt-ghost crt-ghost-old">{effect.previousScore}</span>
        </span>
      )}
      <div className="crt-score-value" aria-label="Score">{value ?? "—"}</div>
    </div>
  );
}

function Line({
  player,
  side,
  scoreEvent,
  metadataFields,
}: {
  readonly player: OverlayPlayer | null;
  readonly side: OverlaySide;
  readonly scoreEvent: ScoreAnimationEvent | undefined;
  readonly metadataFields: readonly OverlayMetadataField[];
}): ReactNode {
  const lineRef = useRef<HTMLElement>(null);
  const effect = useActiveEvent(scoreEvent, CRT_TIMING.score);
  const motion = effect !== null && !prefersReducedMotion() ? effect : null;

  useEffect(() => {
    if (scoreEvent === undefined || lineRef.current === null || !prefersReducedMotion()) {
      return;
    }
    const animations = runReducedScore(lineRef.current);
    return () => {
      for (const animation of animations) {
        animation.cancel();
      }
    };
  }, [scoreEvent]);

  return (
    <section
      className={`crt-line crt-power crt-line-${side === "port" ? "a" : "b"}`}
      ref={lineRef}
    >
      <div className="crt-chassis">
        <div className="crt-tube">
          <div className="crt-tube-content">
            <PlayerName name={player?.displayName ?? "TBD"} prefix={player?.prefix ?? null} />
          </div>
          <span className="crt-snow" aria-hidden="true" />
          <span className="crt-raster" aria-hidden="true" />
        </div>
        <Score value={player?.score ?? null} effect={motion} />
        <div className="crt-lip">
          <span className="crt-line-id">
            <span
              className={`crt-led ${motion === null ? "" : "crt-led-lit"}`}
              key={motion?.sequence ?? "idle"}
              aria-hidden="true"
            />
            <span className="crt-engrave">{LINE_LABELS[side]}</span>
          </span>
          <SmpteStrip pulse={motion} />
        </div>
      </div>
      <PlayerMetadata player={player} fields={metadataFields} />
    </section>
  );
}

function SmpteCard(): ReactNode {
  const { x, y, width, height } = CRT_SCREEN_BOUNDS;
  const barWidth = width / SMPTE_BARS.length;
  const barsHeight = height * 0.67;
  const castellationHeight = height * 0.08;
  const plugeTop = y + barsHeight + castellationHeight;
  const plugeWidth = (barWidth * 5) / 4;
  return (
    <g className="crt-set-card" shapeRendering="crispEdges">
      {SMPTE_BARS.map((color, index) => (
        <rect key={`bar-${color}`} x={x + index * barWidth} y={y} width={barWidth + 0.5} height={barsHeight} fill={color} />
      ))}
      {SMPTE_CASTELLATIONS.map((color, index) => (
        <rect
          key={`castellation-${String(index)}`}
          x={x + index * barWidth}
          y={y + barsHeight}
          width={barWidth + 0.5}
          height={castellationHeight}
          fill={color}
        />
      ))}
      <rect x={x} y={plugeTop} width={width} height={height - barsHeight - castellationHeight} fill="#131313" />
      {SMPTE_PLUGE.slice(0, 3).map((color, index) => (
        <rect
          key={`pluge-${color}`}
          x={x + index * plugeWidth}
          y={plugeTop}
          width={plugeWidth + 0.5}
          height={height - barsHeight - castellationHeight}
          fill={color}
        />
      ))}
      {["#090909", "#131313", "#1d1d1d"].map((color, index) => (
        <rect
          key={`black-${color}`}
          x={x + barWidth * 5 + (index * barWidth) / 3}
          y={plugeTop}
          width={barWidth / 3 + 0.5}
          height={height - barsHeight - castellationHeight}
          fill={color}
        />
      ))}
    </g>
  );
}

function CenterSet(): ReactNode {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clip = `crt-screen-${id}`;
  const pattern = `crt-snow-${id}`;
  const { x, y, width, height } = CRT_SCREEN_BOUNDS;
  return (
    <div className="crt-set crt-power">
      <svg viewBox="0 0 512 512" role="img" aria-label="CRT Legacy">
        <defs>
          <clipPath id={clip}>
            <path d={CRT_SCREEN_PATH} />
          </clipPath>
          <pattern id={pattern} width="128" height="128" patternUnits="userSpaceOnUse">
            <image href={snow} width="128" height="128" />
          </pattern>
        </defs>
        <image href={logo} width="512" height="512" />
        <g clipPath={`url(#${clip})`} aria-hidden="true">
          <SmpteCard />
          <rect className="crt-set-snow" x={x - 64} y={y - 64} width={width + 128} height={height + 128} fill={`url(#${pattern})`} />
          <rect className="crt-set-tracking" x={x} y={y - 6} width={width} height="10" />
          <rect className="crt-set-raster" x={x} y={y} width={width} height={height} />
        </g>
      </svg>
    </div>
  );
}

function RoundReadout({ view }: { readonly view: OverlayView }): ReactNode {
  return (
    <div className="crt-readout crt-round crt-power">
      <span className="crt-round-strip" aria-hidden="true">
        {SMPTE_BARS.map((color, index) => (
          <i key={color} style={barStyle(color, index)} />
        ))}
      </span>
      <span className="crt-engrave">Round</span>
      <div className="crt-tube">
        <div className="crt-readout-text">
          <strong title={view.roundName || undefined}>
            {abbreviateRoundName(view.roundName) || "Waiting for set"}
          </strong>
          <span title={view.phaseName || undefined}>{view.phaseName || "Operator dashboard"}</span>
        </div>
        <span className="crt-raster" aria-hidden="true" />
      </div>
    </div>
  );
}

function ChannelBanner({ view }: { readonly view: OverlayView }): ReactNode {
  return (
    <div className="crt-readout crt-banner crt-power">
      <span className="crt-pluge-tab" aria-hidden="true">
        {SMPTE_PLUGE.map((color) => (
          <i key={color} style={barStyle(color, 0)} />
        ))}
      </span>
      <div className="crt-tube">
        <div className="crt-readout-text">
          <span title={view.tournamentName || undefined}>{view.tournamentName || "Tournament Overlay"}</span>
          <strong title={view.eventName || undefined}>{view.eventName || "No event loaded"}</strong>
        </div>
        <span className="crt-raster" aria-hidden="true" />
      </div>
    </div>
  );
}

function FreshnessOsd({ label }: { readonly label: string | null }): ReactNode {
  const [shown, setShown] = useState(label);
  const leaving = label === null && shown !== null;

  useEffect(() => {
    if (label !== null) {
      setShown(label);
      return;
    }
    const timer = window.setTimeout(() => setShown(null), 160);
    return () => window.clearTimeout(timer);
  }, [label]);

  const text = label ?? shown;
  if (text === null) {
    return null;
  }
  return (
    <div className={`crt-osd ${leaving ? "crt-osd-leaving" : ""}`} role="status">
      <span aria-hidden="true" />
      {text}
    </div>
  );
}

export default function CrtLegacyOverlay({
  view,
  connected,
  animationEvents,
}: OverlayTemplateProps): ReactNode {
  const { rootRef, portScoreEvent, starboardScoreEvent } = useCrtAnimations(animationEvents);

  return (
    <div className="crt-legacy-template">
      <div className="crt-scoreboard" ref={rootRef}>
        <RoundReadout view={view} />
        <Line
          player={view.players[0]}
          side="port"
          scoreEvent={portScoreEvent}
          metadataFields={view.metadataFields}
        />
        <Line
          player={view.players[1]}
          side="starboard"
          scoreEvent={starboardScoreEvent}
          metadataFields={view.metadataFields}
        />
        <CenterSet />
        <ChannelBanner view={view} />
        <FreshnessOsd label={overlayFreshnessLabel(connected, view.status)} />
      </div>
    </div>
  );
}
