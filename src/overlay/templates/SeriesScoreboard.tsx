import type { ReactNode, Ref } from "react";
import type { OverlaySide, ScoreAnimationEvent } from "../../shared/overlay-events.ts";
import { overlayFreshnessLabel } from "../helpers.ts";
import type { OverlayTemplateProps } from "../types.ts";
import { PlayerMetadata, PlayerName } from "./octagon/PlayerDetails.tsx";
import { abbreviateRoundName } from "./octagon/readability.ts";
import "./series-scoreboard.css";

interface SeriesScoreboardProps extends OverlayTemplateProps {
  readonly className: string;
  readonly ref?: Ref<HTMLDivElement>;
  readonly matchArt: ReactNode;
  readonly crest: ReactNode;
  readonly renderScore: (
    side: OverlaySide,
    value: number | null,
    event: ScoreAnimationEvent | undefined,
  ) => ReactNode;
}

export function SeriesScoreboard({
  className,
  ref,
  view,
  connected,
  animationEvents,
  matchArt,
  crest,
  renderScore,
}: SeriesScoreboardProps): ReactNode {
  const freshness = overlayFreshnessLabel(connected, view.status);

  return (
    <div className={`series-scoreboard ${className}`} ref={ref}>
      <div className="series-match">
        {matchArt}
        <strong title={view.roundName || undefined}>
          {abbreviateRoundName(view.roundName) || "Waiting for set"}
        </strong>
        <span>{view.phaseName || "Operator dashboard"}</span>
      </div>
      {(["port", "starboard"] as const).map((side, index) => {
        const player = view.players[index] ?? null;
        const event = animationEvents.findLast(
          (item): item is ScoreAnimationEvent =>
            item.type === "score.changed" && item.side === side,
        );
        return (
          <section className={`series-player series-${side}`} key={side}>
            <div className="series-plate">
              <PlayerName name={player?.displayName ?? "TBD"} prefix={player?.prefix ?? null} />
              {renderScore(side, player?.score ?? null, event)}
            </div>
            <PlayerMetadata player={player} fields={view.metadataFields} />
          </section>
        );
      })}
      {crest}
      <div className="series-event">
        <span title={view.tournamentName || undefined}>
          {view.tournamentName || "Tournament Overlay"}
        </span>
        <strong title={view.eventName || undefined}>
          {view.eventName || "No event loaded"}
        </strong>
      </div>
      {freshness !== null && (
        <div className="series-freshness">
          <span aria-hidden="true" />
          {freshness}
        </div>
      )}
    </div>
  );
}
