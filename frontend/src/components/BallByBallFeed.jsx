import { Radio, Sparkles } from "lucide-react";
import OutcomeBadge from "./OutcomeBadge";
import {
  formatBallOutcome,
  formatDeliveryOver,
} from "../utils/matchUtils";
import { formatFeedHeading } from "../utils/deliveryDisplay";

export default function BallByBallFeed({
  balls,
  catchUpActiveSeq = null,
  liveDeliverySeq = null,
}) {
  const recentStrip = balls.slice(0, 6).reverse();

  return (
    <section aria-label="Ball-by-ball feed" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <h2 className="font-display text-2xl font-bold leading-none text-navy">
          Ball by ball
        </h2>

        {recentStrip.length > 0 && (
          <div
            className="hidden items-center gap-1.5 sm:flex"
            aria-label="Most recent deliveries"
          >
            <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Recent
            </span>
            {recentStrip.map((b) => {
              const out = formatBallOutcome(b);
              return (
                <OutcomeBadge
                  key={`strip-${b.cycle ?? 1}-${b.seq}`}
                  outcome={out}
                  size="sm"
                  title={`Over ${formatDeliveryOver(b)} — ${out.title}`}
                  aria-hidden="true"
                />
              );
            })}
          </div>
        )}
      </div>

      {balls.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-paper text-navy">
            <Radio className="h-5 w-5 animate-pulse" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-bold text-navy">
            No deliveries recorded in this session yet
          </p>
          <p className="mt-1 text-sm text-muted">
            New deliveries will appear here in real time as they arrive.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-line border-t border-line">
          {balls.map((ball, idx) => {
            const outcome = formatBallOutcome(ball);
            const overLabel = formatDeliveryOver(ball);
            const isNewest = idx === 0;
            const isCatchUpHighlighted =
              catchUpActiveSeq !== null &&
              catchUpActiveSeq !== undefined &&
              Number(ball.seq) === Number(catchUpActiveSeq);
            const isLiveNewest =
              isNewest &&
              !isCatchUpHighlighted &&
              liveDeliverySeq !== null &&
              liveDeliverySeq !== undefined &&
              Number(ball.seq) === Number(liveDeliverySeq);
            const rawCommentary =
              typeof ball.commentary === "string"
                ? ball.commentary.trim()
                : typeof ball.text === "string"
                  ? ball.text.trim()
                  : "";
            const hasAiCommentary = rawCommentary.length > 0;
            const commentary = hasAiCommentary
              ? rawCommentary
              : outcome.subtitle;
            const runWord = outcome.runs === 1 ? "run" : "runs";

            const stateClass = isCatchUpHighlighted
              ? "feed-row--catchup bg-flood/25"
              : isLiveNewest
                ? "feed-row--live bg-flood/15"
                : isNewest
                  ? "bg-paper/70"
                  : "";

            return (
              <article
                key={`${ball.cycle ?? 1}-${ball.seq}`}
                aria-current={isCatchUpHighlighted ? "true" : undefined}
                className={`flex items-start gap-3 rounded-xl px-2 py-3.5 transition-colors sm:gap-4 sm:px-3 ${stateClass}`}
              >
                <OutcomeBadge
                  outcome={outcome}
                  size="md"
                  className="kb-badge--feed mt-0.5"
                  aria-hidden="true"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-[15px] font-bold leading-tight text-navy">
                      {formatFeedHeading(overLabel, outcome)}
                    </h3>

                    {isCatchUpHighlighted ? (
                      <span className="rounded-full bg-navy px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-flood">
                        Catching up
                      </span>
                    ) : isLiveNewest ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-flood px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-navy">
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-navy"
                        />
                        Live
                      </span>
                    ) : isNewest ? (
                      <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                        Latest
                      </span>
                    ) : null}
                  </div>

                  <p
                    className={`mt-1 break-words text-sm leading-relaxed ${
                      hasAiCommentary ? "text-navy/80" : "text-muted"
                    }`}
                  >
                    {hasAiCommentary && (
                      <Sparkles
                        className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-ball"
                        aria-label="AI commentary"
                      />
                    )}
                    {commentary}
                  </p>
                </div>

                <div className="shrink-0 pt-0.5 text-right">
                  <p className="text-xs font-bold text-navy tabular">
                    {outcome.runs} {runWord}
                  </p>
                  {outcome.isExtra && (
                    <p className="mt-0.5 text-[10px] font-semibold text-extra-ink">
                      {outcome.isLegal ? "extra" : "not legal"}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] tabular text-muted">
                    #{ball.seq}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
