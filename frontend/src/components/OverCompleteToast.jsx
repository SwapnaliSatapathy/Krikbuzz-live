import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

/**
 * Subtle "over complete" pill shown after the sixth legal delivery of a live
 * over. Uses absolute timestamps from `completion` so it never replays after
 * navigating away, and its own timers so the next delivery does not cut it off.
 */
export default function OverCompleteToast({ completion }) {
  const [activeKey, setActiveKey] = useState(null);

  useEffect(() => {
    if (!completion) return undefined;

    const now = Date.now();
    const untilTimer = Math.max(0, completion.visibleUntil - now);
    const timers = [];

    if (now < completion.visibleFrom) {
      timers.push(
        window.setTimeout(() => {
          setActiveKey(completion.key);
        }, completion.visibleFrom - now)
      );
    } else if (now < completion.visibleUntil) {
      timers.push(
        window.setTimeout(() => {
          setActiveKey(completion.key);
        }, 0)
      );
    }

    if (untilTimer > 0) {
      timers.push(
        window.setTimeout(() => {
          setActiveKey((current) =>
            current === completion.key ? null : current
          );
        }, untilTimer)
      );
    }

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [completion]);

  if (!completion || activeKey !== completion.key) {
    return null;
  }

  const runWord = completion.runs === 1 ? "run" : "runs";
  const visibleMs = Math.max(
    400,
    completion.visibleUntil - completion.visibleFrom
  );
  const beads = Array.isArray(completion.deliveries)
    ? completion.deliveries
    : [];

  return (
    <div className="over-toast-stage">
      <div
        key={completion.key}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{ "--toast-duration": `${visibleMs}ms` }}
        className="over-toast"
      >
        <span className="over-toast__tag">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Over {completion.over} complete
        </span>
        <span className="over-toast__text">
          {completion.runs} {runWord}
          <span aria-hidden="true"> · </span>
          <span className="tabular">
            {completion.battingCode} {completion.score}
          </span>
        </span>
        {beads.length > 0 && (
          <span className="over-toast__beads" aria-hidden="true">
            {beads.map((kind, index) => (
              <span
                key={`${index}-${kind}`}
                className="over-toast__bead"
                style={{ "--bead-i": index }}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
