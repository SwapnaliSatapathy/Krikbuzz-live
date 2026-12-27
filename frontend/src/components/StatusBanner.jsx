import {
  AlertTriangle,
  RotateCcw,
  WifiOff,
} from "lucide-react";
import { API_ORIGIN } from "../config/api";

export function LoadingState() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading match centre…</span>

      <div
        aria-hidden="true"
        className="surface-navy relative overflow-hidden bg-navy"
      >
        <div className="mx-auto max-w-6xl animate-pulse px-4 pb-7 pt-5 sm:px-6">
          <div className="h-7 w-36 rounded-md border border-flood/40 bg-flood/10" />
          <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="space-y-2">
              <div className="h-7 w-24 rounded-lg bg-white/10 sm:w-40" />
              <div className="h-4 w-14 rounded bg-white/10 sm:w-16" />
            </div>
            <div className="mx-auto h-16 w-36 rounded-xl bg-white/10 sm:h-24 sm:w-64" />
            <div className="flex flex-col items-end space-y-2">
              <div className="h-7 w-24 rounded-lg bg-white/10 sm:w-36" />
              <div className="h-4 w-12 rounded bg-white/10 sm:w-16" />
            </div>
          </div>
          <div className="mt-7 flex items-center gap-2.5 border-t border-white/10 pt-5">
            <div className="mr-1 h-4 w-16 rounded bg-white/10" />
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="h-11 w-11 rounded-full bg-white/10 sm:h-16 sm:w-16"
              />
            ))}
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mx-auto grid max-w-6xl animate-pulse gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12"
      >
        <div className="space-y-5 lg:col-span-7">
          <div className="h-36 rounded-2xl bg-navy-800" />
          <div className="card space-y-4 p-5 sm:p-6">
            <div className="h-6 w-32 rounded bg-line" />
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 border-t border-line pt-4"
              >
                <div className="h-12 w-12 shrink-0 rounded-full bg-line/70" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-28 rounded bg-line" />
                  <div className="h-3.5 w-3/4 rounded bg-line/70" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="h-12 rounded-2xl bg-line/70" />
          <div className="card p-5 sm:p-6">
            <div className="h-6 w-40 rounded bg-line" />
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-16 rounded-xl bg-line/60" />
              ))}
            </div>
            <div className="mt-4 h-12 rounded-xl bg-line/70" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="card px-6 py-10 text-center sm:px-10 sm:py-14"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ball/10 text-ball">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 font-display text-3xl font-bold leading-none text-navy">
        Unable to load match stream
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
        {message ||
          `Could not connect to the Krikbuzz Live server at ${API_ORIGIN}.`}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-primary mt-6">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Retry connection
        </button>
      )}
    </div>
  );
}

export function DisconnectedBanner({ connectionStatus, onReconnect }) {
  if (connectionStatus === "connected" || connectionStatus === "connecting") {
    return null;
  }

  const isReconnecting = connectionStatus === "reconnecting";

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
        isReconnecting
          ? "border-extra/30 bg-extra/[0.07] text-extra-ink"
          : "border-ball/30 bg-ball/[0.06] text-ball-dark"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {isReconnecting
            ? "Connection interrupted. Attempting to resume from your last received delivery..."
            : "Disconnected from the live match feed. Waiting to reconnect."}
        </span>
      </div>
      {onReconnect && (
        <button
          type="button"
          onClick={onReconnect}
          className="btn btn-secondary btn-sm"
        >
          Reconnect now
        </button>
      )}
    </div>
  );
}
