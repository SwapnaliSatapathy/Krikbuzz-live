import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import axios from "axios";
import { RotateCcw } from "lucide-react";
import { connectToMatch } from "./socket";
import { MATCHES_API_BASE } from "./config/api";
import useMediaQuery from "./hooks/useMediaQuery";
import MatchHeader from "./components/MatchHeader";
import Scoreboard from "./components/Scoreboard";
import LatestDeliveryHighlight from "./components/LatestDeliveryHighlight";
import BallByBallFeed from "./components/BallByBallFeed";
import LiveDeliveryOverlay from "./components/LiveDeliveryOverlay";
import OverCompleteToast from "./components/OverCompleteToast";
import FanChat from "./components/FanChat";
import PredictionCard from "./components/PredictionCard";
import Leaderboard from "./components/Leaderboard";
import AskMatch from "./components/AskMatch";
import AdminControls from "./components/AdminControls";
import CatchUpBanner from "./components/CatchUpBanner";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import HomePage from "./pages/HomePage";
import {
  DisconnectedBanner,
  ErrorState,
  LoadingState,
} from "./components/StatusBanner";
import {
  applyBallToMatchState,
  applyCommentaryToBall,
  createInitialMatchState,
  formatBallOutcome,
  normalizeMatchState,
  parseCommentaryPayload,
} from "./utils/matchUtils";
import { findOverCompletingRow } from "./utils/overUtils";
import {
  OVER_TOAST_DURATION_MS,
  getDeliveryDuration,
  getOverCompleteDelay,
  nowMs,
} from "./utils/deliveryDisplay";

const MATCH_ID = "demo";
const MATCH_API_URL = `${MATCHES_API_BASE}/${MATCH_ID}`;
const MAX_FEED_BALLS = 100;
const INITIAL_SYNC_SETTLE_MS = 450;
const INITIAL_CONNECT_FALLBACK_MS = 900;

const DESKTOP_TABS = [
  { id: "predict", label: "Predict" },
  { id: "leaders", label: "Leaders" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
];

const MOBILE_TABS = [
  { id: "feed", label: "Feed" },
  { id: "predict", label: "Predict" },
  { id: "leaders", label: "Leaders" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
];

function getTabPanelId(scope, id) {
  return `${scope}-panel-${id}`;
}

function getTabButtonId(scope, id) {
  return `${scope}-tab-${id}`;
}

function MatchCenter({
  matchState,
  balls,
  isLoading,
  errorMessage,
  connectionStatus,
  resetNotice,
  catchUpSession,
  catchUpActiveSeq,
  onCatchUpActiveSeqChange,
  onDismissCatchUp,
  socketInstance,
  liveDelivery,
  handleRetry,
  handleManualReconnect,
}) {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [desktopTab, setDesktopTab] = useState("predict");
  const [mobileTab, setMobileTab] = useState("feed");
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);
  const [mountedAt] = useState(nowMs);
  const tabRefs = useRef({});

  const latestBall = balls[0] || null;
  const currentOver = Number(matchState?.over) || 0;
  const currentBall = Number(matchState?.ball) || 0;
  const targetOver = currentBall === 0 ? currentOver : currentOver + 1;

  // Freshness-gated live sequence: navigation/remounts never replay the row,
  // latest-delivery or bead-pop animations for an old delivery. A delivery
  // received after mount has receivedAt >= mountedAt, so it is always fresh.
  const liveOutcome = liveDelivery?.ball
    ? formatBallOutcome(liveDelivery.ball)
    : null;
  const liveReceivedAt = Number(liveDelivery?.receivedAt);
  const hasLiveSeq =
    liveDelivery?.seq !== null && liveDelivery?.seq !== undefined;
  const animatedLiveSeq =
    hasLiveSeq &&
    Boolean(liveOutcome) &&
    (!Number.isFinite(liveReceivedAt) ||
      mountedAt - liveReceivedAt <
        getDeliveryDuration(liveOutcome.kind) + 400)
      ? Number(liveDelivery.seq)
      : null;

  const handleTabKeyDown = (event, index, tabs, scope, setActiveTab) => {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowLeft" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }

    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;

    const nextId = tabs[nextIndex].id;
    setActiveTab(nextId);
    tabRefs.current[`${scope}-${nextId}`]?.focus();
  };

  const handlePredictionSuccess = () => {
    setLeaderboardRefreshKey((prev) => prev + 1);
  };

  const panels = {
    predict: (
      <PredictionCard
        matchId={MATCH_ID}
        matchState={matchState}
        onPredictionSuccess={handlePredictionSuccess}
      />
    ),
    leaders: (
      <Leaderboard
        matchId={MATCH_ID}
        innings={matchState.innings}
        targetOver={targetOver}
        refreshTrigger={leaderboardRefreshKey}
      />
    ),
    chat: <FanChat socket={socketInstance} matchId={MATCH_ID} />,
    ask: <AskMatch matchId={MATCH_ID} />,
  };

  const showDisconnected =
    connectionStatus !== "connected" && connectionStatus !== "connecting";

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-paper">
      {isLoading ? (
        <LoadingState />
      ) : errorMessage ? (
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <ErrorState message={errorMessage} onRetry={handleRetry} />
        </div>
      ) : (
        <>
          <Scoreboard
            matchState={matchState}
            balls={balls}
            liveDelivery={liveDelivery}
            catchUpActiveSeq={catchUpActiveSeq}
            connectionStatus={connectionStatus}
          />

          {!isDesktop && catchUpSession && (
            <CatchUpBanner
              key={catchUpSession.id}
              catchUpSession={catchUpSession}
              onActiveSeqChange={onCatchUpActiveSeqChange}
              onDismiss={onDismissCatchUp}
              fullBleed
            />
          )}

          <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 sm:pt-5 lg:pb-10">
            {(resetNotice || showDisconnected) && (
              <div className="mb-4 space-y-3">
                {resetNotice && (
                  <div
                    role="status"
                    className="animate-ball-in flex items-center gap-2.5 rounded-2xl border border-flood/60 bg-flood/25 px-4 py-3 text-sm font-semibold text-navy"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0 text-navy" aria-hidden="true" />
                    Match simulation was reset. Streaming fresh innings from the start.
                  </div>
                )}
                <DisconnectedBanner
                  connectionStatus={connectionStatus}
                  onReconnect={handleManualReconnect}
                />
              </div>
            )}

            <div className="empty:hidden mb-4 sm:mb-5">
              <AdminControls />
            </div>

            {isDesktop ? (
              <div className="grid items-start gap-5 lg:grid-cols-12">
                {/* Left column: catch-up strip, latest delivery, ball by ball */}
                <div className="space-y-5 lg:col-span-7">
                  {catchUpSession && (
                    <CatchUpBanner
                      key={catchUpSession.id}
                      catchUpSession={catchUpSession}
                      onActiveSeqChange={onCatchUpActiveSeqChange}
                      onDismiss={onDismissCatchUp}
                    />
                  )}

                  <LatestDeliveryHighlight
                    latestBall={latestBall}
                    liveDeliverySeq={animatedLiveSeq}
                  />

                  <BallByBallFeed
                    balls={balls}
                    catchUpActiveSeq={catchUpActiveSeq}
                    liveDeliverySeq={animatedLiveSeq}
                  />
                </div>

                {/* Right column: tabbed card */}
                <div className="lg:col-span-5">
                  <div
                    role="tablist"
                    aria-label="Match centre panels"
                    className="tab-strip mb-4"
                  >
                    {DESKTOP_TABS.map((tab, index) => {
                      const isActive = desktopTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={(node) => {
                            tabRefs.current[`desktop-${tab.id}`] = node;
                          }}
                          type="button"
                          role="tab"
                          id={getTabButtonId("desktop", tab.id)}
                          aria-selected={isActive}
                          aria-controls={getTabPanelId("desktop", tab.id)}
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => setDesktopTab(tab.id)}
                          onKeyDown={(event) =>
                            handleTabKeyDown(
                              event,
                              index,
                              DESKTOP_TABS,
                              "desktop",
                              setDesktopTab
                            )
                          }
                          className="tab-btn"
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {DESKTOP_TABS.map((tab) => (
                    <div
                      key={tab.id}
                      id={getTabPanelId("desktop", tab.id)}
                      role="tabpanel"
                      aria-labelledby={getTabButtonId("desktop", tab.id)}
                      hidden={desktopTab !== tab.id}
                      className="tab-panel"
                    >
                      {panels[tab.id]}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-4 sm:space-y-5">
                  <div
                    id={getTabPanelId("mobile", "feed")}
                    role="tabpanel"
                    aria-labelledby={getTabButtonId("mobile", "feed")}
                    hidden={mobileTab !== "feed"}
                    className="tab-panel space-y-4 sm:space-y-5"
                  >
                    <LatestDeliveryHighlight
                      latestBall={latestBall}
                      liveDeliverySeq={animatedLiveSeq}
                    />

                    <BallByBallFeed
                      balls={balls}
                      catchUpActiveSeq={catchUpActiveSeq}
                      liveDeliverySeq={animatedLiveSeq}
                    />
                  </div>

                  {MOBILE_TABS.filter((tab) => tab.id !== "feed").map((tab) => (
                    <div
                      key={tab.id}
                      id={getTabPanelId("mobile", tab.id)}
                      role="tabpanel"
                      aria-labelledby={getTabButtonId("mobile", tab.id)}
                      hidden={mobileTab !== tab.id}
                      className="tab-panel"
                    >
                      {panels[tab.id]}
                    </div>
                  ))}
                </div>

                {/* Mobile fixed bottom tabs */}
                <nav
                  aria-label="Match centre sections"
                  className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden"
                >
                  <div
                    role="tablist"
                    aria-label="Match centre panels"
                    className="mx-auto flex max-w-xl items-center gap-2"
                  >
                    {MOBILE_TABS.map((tab, index) => {
                      const isActive = mobileTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={(node) => {
                            tabRefs.current[`mobile-${tab.id}`] = node;
                          }}
                          type="button"
                          role="tab"
                          id={getTabButtonId("mobile", tab.id)}
                          aria-selected={isActive}
                          aria-controls={getTabPanelId("mobile", tab.id)}
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => setMobileTab(tab.id)}
                          onKeyDown={(event) =>
                            handleTabKeyDown(
                              event,
                              index,
                              MOBILE_TABS,
                              "mobile",
                              setMobileTab
                            )
                          }
                          className={`min-h-12 flex-1 rounded-xl border px-2 text-sm font-bold transition-colors ${
                            isActive
                              ? "border-navy bg-navy text-white shadow-[0_10px_22px_-14px_rgba(7,23,46,0.85)]"
                              : "border-navy/20 bg-white text-navy hover:bg-paper"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </nav>
              </>
            )}
          </main>
        </>
      )}
    </div>
  );
}

function App() {
  const location = useLocation();
  const isAuthRoute =
    location.pathname === "/login" || location.pathname === "/signup";
  const showConnectionStatus = location.pathname === "/";
  const [matchState, setMatchState] = useState(createInitialMatchState);
  const [balls, setBalls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [resetNotice, setResetNotice] = useState(false);
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const [socketInstance, setSocketInstance] = useState(null);
  const [catchUpSession, setCatchUpSession] = useState(null);
  const [catchUpActiveSeq, setCatchUpActiveSeq] = useState(null);
  const [liveDelivery, setLiveDelivery] = useState(null);
  const [overComplete, setOverComplete] = useState(null);

  const lastSeqRef = useRef(0);
  const currentCycleRef = useRef(1);
  const socketRef = useRef(null);
  const resetTimerRef = useRef(null);
  const pendingCommentaryRef = useRef(new Map());
  const disconnectedAtSeqRef = useRef(null);
  const isCatchingUpRef = useRef(false);
  const isReplayingRef = useRef(false);
  const catchUpBatchRef = useRef([]);
  const catchUpTimerRef = useRef(null);
  const catchUpSessionIdRef = useRef(0);
  const isInitialSyncRef = useRef(false);
  const initialSyncTimerRef = useRef(null);
  const replayCutoffSeqRef = useRef(0);
  const seenCelebrationSeqsRef = useRef(new Set());
  const seenOverCompletionsRef = useRef(new Set());

  const handleDismissCatchUp = useCallback(() => {
    setCatchUpSession(null);
    setCatchUpActiveSeq(null);
  }, []);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setConnectionStatus("connecting");
    setSessionAttempt((prev) => prev + 1);
  }, []);

  const handleManualReconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) {
      handleRetry();
      return;
    }
    socket.io.opts.query = {
      ...socket.io.opts.query,
      matchId: MATCH_ID,
      since: lastSeqRef.current,
    };
    setConnectionStatus("reconnecting");
    socket.connect();
  }, [handleRetry]);

  // Subtle over-completion cue: fires once per live 6th legal delivery, after
  // the delivery's own scene has finished. Replays/catch-up never reach
  // liveDelivery, and the Set guards commentary-driven re-renders.
  useEffect(() => {
    if (!liveDelivery?.ball) return;

    const seq = Number(liveDelivery.seq);
    const cycle = Number(currentCycleRef.current) || 1;
    const key = `${cycle}:${seq}`;
    if (seenOverCompletionsRef.current.has(key)) return;

    const found = findOverCompletingRow(balls, seq);
    if (!found) return;

    seenOverCompletionsRef.current.add(key);

    const { current, row } = found;
    const battingCode = matchState?.battingTeam === "AUS" ? "AUS" : "IND";
    const battingTeam = matchState?.teams?.[battingCode] || {};
    const visibleFrom =
      Date.now() + getOverCompleteDelay(row.outcome.kind);

    setOverComplete({
      key,
      visibleFrom,
      visibleUntil: visibleFrom + OVER_TOAST_DURATION_MS,
      over: current.over,
      runs: current.overRuns,
      battingCode,
      score: `${Number(battingTeam?.runs) || 0}/${Number(battingTeam?.wickets) || 0}`,
      deliveries: current.deliveries.map((item) => item.outcome.kind),
    });
  }, [liveDelivery, balls, matchState]);

  useEffect(() => {
    let socket;
    let active = true;
    const pendingCommentaryMap = pendingCommentaryRef.current;
    const seenCelebrationSeqs = seenCelebrationSeqsRef.current;
    const seenOverCompletions = seenOverCompletionsRef.current;

    const startWatching = async () => {
      try {
        const response = await axios.get(MATCH_API_URL);
        if (!active) return;

        const data = response.data || {};
        const latestSeq = Number(data.lastBallSeq) || 0;
        lastSeqRef.current = latestSeq;
        currentCycleRef.current = Number(data.currentCycle) || 1;
        replayCutoffSeqRef.current = latestSeq;
        isInitialSyncRef.current = true;
        seenCelebrationSeqsRef.current.clear();
        seenOverCompletions.clear();
        setLiveDelivery(null);
        setOverComplete(null);

        setMatchState(normalizeMatchState(data, createInitialMatchState()));

        const initialBalls = Array.isArray(data.balls)
          ? [...data.balls].sort((a, b) => (b.seq || 0) - (a.seq || 0))
          : Array.isArray(data.recentBalls)
            ? [...data.recentBalls].sort((a, b) => (b.seq || 0) - (a.seq || 0))
            : [];
        setBalls(initialBalls.slice(0, MAX_FEED_BALLS));
        setErrorMessage(null);
        setIsLoading(false);

        const clearInitialSyncTimer = () => {
          if (initialSyncTimerRef.current) {
            clearTimeout(initialSyncTimerRef.current);
            initialSyncTimerRef.current = null;
          }
        };

        const finishInitialSync = () => {
          clearInitialSyncTimer();
          isInitialSyncRef.current = false;
        };

        const scheduleInitialSyncEnd = (delay = INITIAL_SYNC_SETTLE_MS) => {
          if (!active) return;
          clearInitialSyncTimer();
          initialSyncTimerRef.current = setTimeout(() => {
            initialSyncTimerRef.current = null;
            if (active) isInitialSyncRef.current = false;
          }, delay);
        };

        const finalizeCatchUpBatch = ({ keepDisconnectAnchor = false } = {}) => {
          if (catchUpTimerRef.current) {
            clearTimeout(catchUpTimerRef.current);
            catchUpTimerRef.current = null;
          }
          const batch = catchUpBatchRef.current;
          catchUpBatchRef.current = [];
          isCatchingUpRef.current = false;
          if (!keepDisconnectAnchor) {
            disconnectedAtSeqRef.current = null;
          }
          finishInitialSync();

          if (!active || batch.length === 0) return;

          const seenSeqs = new Set();
          const ordered = [...batch]
            .sort((a, b) => Number(a.seq) - Number(b.seq))
            .filter((item) => {
              const s = Number(item.seq);
              if (seenSeqs.has(s)) return false;
              seenSeqs.add(s);
              return true;
            });

          if (ordered.length > 0) {
            catchUpSessionIdRef.current += 1;
            setCatchUpSession({
              id: catchUpSessionIdRef.current,
              deliveries: ordered,
            });
          }
        };

        socket = connectToMatch(MATCH_ID, latestSeq);
        socketRef.current = socket;
        setSocketInstance(socket);

        const handleCommentary = (commentaryPayload) => {
          if (!active) return;
          const parsed = parseCommentaryPayload(commentaryPayload, {
            matchId: MATCH_ID,
            currentCycle: currentCycleRef.current,
          });
          if (!parsed) return;

          if (parsed.seq > lastSeqRef.current) {
            pendingCommentaryRef.current.set(
              `${parsed.cycle}:${parsed.seq}`,
              parsed.commentary
            );
            while (pendingCommentaryRef.current.size > 50) {
              const oldestKey = pendingCommentaryRef.current.keys().next().value;
              pendingCommentaryRef.current.delete(oldestKey);
            }
            return;
          }

          // Commentary can arrive after later deliveries (AI generation is
          // asynchronous), so update the matching delivery anywhere in the feed.
          setBalls((previousBalls) =>
            applyCommentaryToBall(previousBalls, parsed, parsed.commentary)
          );
        };

        socket.on("commentary", handleCommentary);

        socket.io.on("reconnect_attempt", () => {
          if (!active) return;
          socket.io.opts.query = {
            ...socket.io.opts.query,
            matchId: MATCH_ID,
            since: lastSeqRef.current,
          };
          setConnectionStatus("reconnecting");
        });

        socket.io.on("reconnect", () => {
          if (!active) return;
          setConnectionStatus("connected");
        });

        const triggerCycleResetState = (nextCycle) => {
          currentCycleRef.current = nextCycle;
          replayCutoffSeqRef.current = 0;
          pendingCommentaryRef.current.clear();
          seenCelebrationSeqsRef.current.clear();
          seenOverCompletions.clear();
          setLiveDelivery(null);
          setOverComplete(null);
          setBalls([]);
          setResetNotice(true);
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
          resetTimerRef.current = setTimeout(() => {
            if (active) setResetNotice(false);
          }, 4000);
        };

        socket.on("connect", () => {
          if (!active) return;
          setConnectionStatus("connected");
          socket.off("commentary", handleCommentary);
          socket.on("commentary", handleCommentary);

          if (disconnectedAtSeqRef.current !== null) {
            isReplayingRef.current = true;
            isCatchingUpRef.current = true;
            catchUpBatchRef.current = [];
            if (catchUpTimerRef.current) clearTimeout(catchUpTimerRef.current);
            // Safety fallback only if a server does not emit replay_complete.
            catchUpTimerRef.current = setTimeout(
              () => {
                isReplayingRef.current = false;
                finalizeCatchUpBatch({ keepDisconnectAnchor: true });
              },
              2500
            );
          } else if (isInitialSyncRef.current) {
            // Keep initial handshake deliveries muted until replay_complete
            // arrives (or fallback timer expires).
            scheduleInitialSyncEnd(INITIAL_CONNECT_FALLBACK_MS);
          }
        });

        socket.on("connect_error", () => {
          if (!active) return;
          setConnectionStatus((prev) =>
            prev === "reconnecting" ? "reconnecting" : "disconnected"
          );
        });

        socket.on("disconnect", () => {
          if (!active) return;
          socket.off("commentary", handleCommentary);
          // Anchor the catch-up window to the last delivery actually processed.
          if (disconnectedAtSeqRef.current === null) {
            disconnectedAtSeqRef.current = lastSeqRef.current;
          }
          isReplayingRef.current = false;
          isCatchingUpRef.current = false;
          catchUpBatchRef.current = [];
          clearInitialSyncTimer();
          if (catchUpTimerRef.current) {
            clearTimeout(catchUpTimerRef.current);
            catchUpTimerRef.current = null;
          }
          setConnectionStatus("disconnected");
        });

        socket.on("match_state", (statePayload) => {
          if (!active || !statePayload) return;
          if (
            statePayload.currentCycle !== undefined &&
            statePayload.currentCycle !== null
          ) {
            const nextCycle = Number(statePayload.currentCycle);
            if (Number.isFinite(nextCycle) && nextCycle > currentCycleRef.current) {
              triggerCycleResetState(nextCycle);
            }
          }
          const serverLastSeq = Number(statePayload.lastBallSeq) || 0;
          replayCutoffSeqRef.current = Math.max(
            replayCutoffSeqRef.current || 0,
            serverLastSeq
          );
          setMatchState((prev) => normalizeMatchState(statePayload, prev));

          if (disconnectedAtSeqRef.current === null) {
            isInitialSyncRef.current = true;
            scheduleInitialSyncEnd();
          }
        });

        socket.on("replay_start", (replayPayload) => {
          if (!active) return;
          clearInitialSyncTimer();
          if (catchUpTimerRef.current) {
            clearTimeout(catchUpTimerRef.current);
            catchUpTimerRef.current = null;
          }

          if (
            replayPayload?.currentCycle !== undefined &&
            replayPayload?.currentCycle !== null
          ) {
            const nextCycle = Number(replayPayload.currentCycle);
            if (Number.isFinite(nextCycle) && nextCycle > currentCycleRef.current) {
              triggerCycleResetState(nextCycle);
            }
          }

          isReplayingRef.current = true;
          if (disconnectedAtSeqRef.current !== null) {
            isCatchingUpRef.current = true;
            catchUpBatchRef.current = [];
          } else {
            isInitialSyncRef.current = true;
          }
        });

        socket.on("replay_complete", (replayPayload) => {
          if (!active) return;
          isReplayingRef.current = false;
          if (
            replayPayload?.throughSeq !== undefined &&
            replayPayload?.throughSeq !== null
          ) {
            const throughSeq = Number(replayPayload.throughSeq);
            if (Number.isFinite(throughSeq)) {
              replayCutoffSeqRef.current = Math.max(
                replayCutoffSeqRef.current || 0,
                throughSeq
              );
            }
          }
          finalizeCatchUpBatch();
        });

        socket.on("ball", (ballData) => {
          if (!active || !ballData) return;
          const seq = Number(ballData.seq);
          if (!Number.isFinite(seq)) return;

          const hasBallCycle =
            ballData.cycle !== undefined && ballData.cycle !== null;
          const ballCycle = hasBallCycle
            ? Number(ballData.cycle)
            : currentCycleRef.current;
          if (hasBallCycle && Number.isFinite(ballCycle)) {
            if (ballCycle < currentCycleRef.current) {
              return;
            }
            if (ballCycle > currentCycleRef.current) {
              triggerCycleResetState(ballCycle);
            }
          }

          const replayedCommentary =
            typeof ballData.commentary === "string"
              ? ballData.commentary.trim()
              : "";

          if (seq <= lastSeqRef.current) {
            if (replayedCommentary) {
              setBalls((previousBalls) =>
                applyCommentaryToBall(
                  previousBalls,
                  {
                    matchId: ballData.matchId || MATCH_ID,
                    cycle: ballCycle,
                    seq,
                  },
                  replayedCommentary
                )
              );
            }
            return;
          }

          // Replay/live classification uses explicit server replay markers and
          // client replay state; replayed balls never trigger celebrations.
          const isReplayDelivery =
            Boolean(ballData.isReplay) ||
            isReplayingRef.current ||
            isCatchingUpRef.current ||
            isInitialSyncRef.current ||
            seq <= replayCutoffSeqRef.current;

          const pendingKey = `${ballCycle}:${seq}`;
          const pendingCommentary = pendingCommentaryRef.current.get(pendingKey);
          for (const key of pendingCommentaryRef.current.keys()) {
            const [entryCycleStr] = String(key).split(":");
            const entryCycle = Number(entryCycleStr);
            if (entryCycle < ballCycle || key === pendingKey) {
              pendingCommentaryRef.current.delete(key);
            }
          }

          const nextBall =
            !replayedCommentary && pendingCommentary
              ? { ...ballData, commentary: pendingCommentary }
              : ballData;

          setBalls((previousBalls) => {
            if (previousBalls.some((item) => Number(item.seq) === seq)) {
              return previousBalls;
            }
            return [nextBall, ...previousBalls]
              .sort((a, b) => Number(b.seq) - Number(a.seq))
              .slice(0, MAX_FEED_BALLS);
          });
          setMatchState((prev) => applyBallToMatchState(prev, nextBall));
          lastSeqRef.current = Math.max(lastSeqRef.current, seq);

          if (
            isReplayDelivery &&
            disconnectedAtSeqRef.current !== null &&
            seq > disconnectedAtSeqRef.current
          ) {
            catchUpBatchRef.current.push(nextBall);
          }

          if (
            !isReplayDelivery &&
            !seenCelebrationSeqsRef.current.has(seq)
          ) {
            seenCelebrationSeqsRef.current.add(seq);
            setLiveDelivery({
              seq,
              ball: nextBall,
              receivedAt: Date.now(),
            });
          }
        });

        socket.on("match_reset", (resetPayload) => {
          if (!active) return;
          const resetSeq = Number(resetPayload?.lastBallSeq) || 0;
          lastSeqRef.current = resetSeq;
          currentCycleRef.current =
            Number(resetPayload?.currentCycle) || currentCycleRef.current + 1;
          replayCutoffSeqRef.current = resetSeq;
          pendingCommentaryRef.current.clear();
          disconnectedAtSeqRef.current = null;
          isReplayingRef.current = false;
          isCatchingUpRef.current = false;
          catchUpBatchRef.current = [];
          finishInitialSync();
          seenCelebrationSeqsRef.current.clear();
          seenOverCompletions.clear();
          setLiveDelivery(null);
          setOverComplete(null);
          if (catchUpTimerRef.current) {
            clearTimeout(catchUpTimerRef.current);
            catchUpTimerRef.current = null;
          }
          setCatchUpSession(null);
          setCatchUpActiveSeq(null);

          if (socket?.io?.opts?.query) {
            socket.io.opts.query = {
              ...socket.io.opts.query,
              matchId: MATCH_ID,
              since: resetSeq,
            };
          }

          const resetBalls = Array.isArray(resetPayload?.balls)
            ? [...resetPayload.balls].sort(
                (a, b) => (Number(b?.seq) || 0) - (Number(a?.seq) || 0)
              )
            : [];
          setBalls(resetBalls);
          setMatchState(
            resetPayload
              ? normalizeMatchState(resetPayload, createInitialMatchState())
              : createInitialMatchState()
          );

          setResetNotice(true);
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
          resetTimerRef.current = setTimeout(() => {
            if (active) setResetNotice(false);
          }, 4000);
        });
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            "Failed to fetch match details."
        );
        setConnectionStatus("disconnected");
        setIsLoading(false);
      }
    };

    startWatching();

    return () => {
      active = false;
      pendingCommentaryMap.clear();
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (catchUpTimerRef.current) clearTimeout(catchUpTimerRef.current);
      if (initialSyncTimerRef.current) {
        clearTimeout(initialSyncTimerRef.current);
        initialSyncTimerRef.current = null;
      }
      disconnectedAtSeqRef.current = null;
      isReplayingRef.current = false;
      isCatchingUpRef.current = false;
      isInitialSyncRef.current = false;
      catchUpBatchRef.current = [];
      seenCelebrationSeqs.clear();
      seenOverCompletions.clear();
      if (socket) {
        socket.off("commentary");
        socket.removeAllListeners();
        socket.disconnect();
      }
      socketRef.current = null;
      setSocketInstance(null);
    };
  }, [sessionAttempt]);

  return (
    <div className="min-h-screen bg-paper text-navy">
      {!isAuthRoute && (
        <MatchHeader
          connectionStatus={connectionStatus}
          showConnectionStatus={showConnectionStatus}
        />
      )}

      <Routes>
        <Route
          path="/"
          element={
            <MatchCenter
              matchState={matchState}
              balls={balls}
              isLoading={isLoading}
              errorMessage={errorMessage}
              connectionStatus={connectionStatus}
              resetNotice={resetNotice}
              catchUpSession={catchUpSession}
              catchUpActiveSeq={catchUpActiveSeq}
              onCatchUpActiveSeqChange={setCatchUpActiveSeq}
              onDismissCatchUp={handleDismissCatchUp}
              socketInstance={socketInstance}
              liveDelivery={liveDelivery}
              handleRetry={handleRetry}
              handleManualReconnect={handleManualReconnect}
            />
          }
        />
        <Route
          path="/home"
          element={
            <HomePage
              matchState={matchState}
              balls={balls}
              isLoading={isLoading}
              errorMessage={errorMessage}
              onRetry={handleRetry}
              liveDelivery={liveDelivery}
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <LiveDeliveryOverlay liveDelivery={liveDelivery} />
      <OverCompleteToast completion={overComplete} />
    </div>
  );
}

export default App;
