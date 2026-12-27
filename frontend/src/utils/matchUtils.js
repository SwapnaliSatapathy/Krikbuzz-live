/**
 * Utilities for normalizing Krikbuzz Live match state, balls, and display badges.
 * Defensive against partial payloads while preserving existing backend contracts.
 */

export const TEAM_META = {
  IND: {
    code: "IND",
    name: "India",
    flag: "🇮🇳",
    accent: "text-four",
    ring: "ring-four/30",
    bg: "bg-four/10",
    plate: "bg-four text-white",
  },
  AUS: {
    code: "AUS",
    name: "Australia",
    flag: "🇦🇺",
    accent: "text-navy",
    ring: "ring-flood/60",
    bg: "bg-flood/20",
    plate: "bg-flood text-navy",
  },
};

export function normalizeTeamCode(team) {
  if (!team) return null;
  const raw = typeof team === "string" ? team : team.code || team.shortName || team.name || "";
  const upper = raw.trim().toUpperCase();
  if (upper === "IND" || upper.includes("INDIA")) return "IND";
  if (upper === "AUS" || upper.includes("AUSTRALIA")) return "AUS";
  return null;
}

export function createInitialMatchState() {
  return {
    matchId: "demo",
    status: "live",
    innings: 1,
    battingTeam: "IND",
    over: 0,
    ball: 0,
    oversDisplay: "0.0",
    target: null,
    lastBallSeq: 0,
    authoritativeSeq: 0,
    simulated: true,
    teams: {
      IND: {
        ...TEAM_META.IND,
        runs: 0,
        wickets: 0,
        overs: "0.0",
      },
      AUS: {
        ...TEAM_META.AUS,
        runs: 0,
        wickets: 0,
        overs: "0.0",
      },
    },
  };
}

function formatOversValue(rawOvers) {
  if (rawOvers === undefined || rawOvers === null) return "0.0";
  if (typeof rawOvers === "number") {
    return Number.isInteger(rawOvers) ? `${rawOvers}.0` : String(rawOvers);
  }
  return String(rawOvers);
}

function formatOversFromNumbers(over, ball) {
  const safeOver = Number.isFinite(Number(over)) ? Number(over) : 0;
  const safeBall = Number.isFinite(Number(ball)) ? Number(ball) : 0;
  return `${safeOver}.${safeBall}`;
}

function extractTeamStats(source, fallback) {
  if (!source || typeof source !== "object") return fallback;
  const runs =
    source.runs ?? source.score ?? source.totalRuns ?? fallback.runs;
  const wickets =
    source.wickets ?? source.totalWickets ?? fallback.wickets;
  const rawOvers =
    source.overs !== undefined
      ? source.overs
      : source.over !== undefined && source.ball !== undefined
        ? formatOversFromNumbers(source.over, source.ball)
        : fallback.overs;

  return {
    ...fallback,
    runs: Number(runs) || 0,
    wickets: Number(wickets) || 0,
    overs: formatOversValue(rawOvers),
  };
}

function applyTeamContainers(container, nextTeams) {
  if (!container || typeof container !== "object") return false;
  let updated = false;

  if (Array.isArray(container.teams)) {
    for (const item of container.teams) {
      const code = normalizeTeamCode(item);
      if (code && nextTeams[code]) {
        nextTeams[code] = extractTeamStats(item, nextTeams[code]);
        updated = true;
      }
    }
  } else if (container.teams && typeof container.teams === "object") {
    for (const [key, value] of Object.entries(container.teams)) {
      const code = normalizeTeamCode(key) || normalizeTeamCode(value);
      if (code && nextTeams[code]) {
        nextTeams[code] = extractTeamStats(value, nextTeams[code]);
        updated = true;
      }
    }
  }

  for (const candidate of [container.teamA, container.teamB]) {
    const code = normalizeTeamCode(candidate);
    if (code && nextTeams[code]) {
      nextTeams[code] = extractTeamStats(candidate, nextTeams[code]);
      updated = true;
    }
  }

  for (const [key, fallbackCode] of [
    ["india", "IND"],
    ["australia", "AUS"],
    ["IND", "IND"],
    ["AUS", "AUS"],
  ]) {
    if (container[key] && typeof container[key] === "object") {
      nextTeams[fallbackCode] = extractTeamStats(
        container[key],
        nextTeams[fallbackCode]
      );
      updated = true;
    }
  }

  return updated;
}

export function normalizeMatchState(payload, prevState = createInitialMatchState()) {
  if (!payload || typeof payload !== "object") return prevState;

  const base = createInitialMatchState();
  const nextTeams = {
    IND: { ...prevState.teams.IND },
    AUS: { ...prevState.teams.AUS },
  };

  applyTeamContainers(payload, nextTeams);
  if (payload.score && typeof payload.score === "object") {
    applyTeamContainers(payload.score, nextTeams);
  }

  const innings = Number(payload.innings ?? payload.currentInnings ?? prevState.innings) || 1;
  const battingCode =
    normalizeTeamCode(payload.battingTeam ?? payload.currentBattingTeam) ||
    (innings === 2 ? "AUS" : prevState.battingTeam || "IND");

  const over =
    payload.over !== undefined
      ? Number(payload.over) || 0
      : payload.currentOver !== undefined
        ? Number(payload.currentOver) || 0
        : prevState.over;

  const ball =
    payload.ball !== undefined
      ? Number(payload.ball) || 0
      : payload.currentBall !== undefined
        ? Number(payload.currentBall) || 0
        : prevState.ball;

  const oversDisplay =
    payload.overs !== undefined
      ? formatOversValue(payload.overs)
      : formatOversFromNumbers(over, ball);

  // Only apply flat top-level score/runs if numeric (not a nested score object)
  const flatScore =
    typeof payload.score === "number"
      ? payload.score
      : typeof payload.runs === "number"
        ? payload.runs
        : typeof payload.totalRuns === "number"
          ? payload.totalRuns
          : undefined;

  if (flatScore !== undefined) {
    nextTeams[battingCode].runs = flatScore;
  }
  if (typeof payload.wickets === "number" || typeof payload.totalWickets === "number") {
    nextTeams[battingCode].wickets = payload.wickets ?? payload.totalWickets;
  }

  const seq = Number(payload.lastBallSeq ?? payload.seq ?? prevState.lastBallSeq) || 0;

  return {
    ...base,
    ...prevState,
    matchId: payload.matchId ?? payload.id ?? prevState.matchId,
    status: payload.status ?? prevState.status ?? "live",
    innings,
    battingTeam: battingCode,
    over,
    ball,
    oversDisplay,
    target: payload.target ?? prevState.target ?? null,
    lastBallSeq: seq,
    authoritativeSeq: seq,
    simulated: payload.simulated ?? payload.isSimulated ?? true,
    teams: nextTeams,
  };
}

export function applyBallToMatchState(prevState, ball) {
  if (!ball || typeof ball !== "object") return prevState;

  const seq = Number(ball.seq) || prevState.lastBallSeq;
  const innings = Number(ball.innings ?? prevState.innings) || prevState.innings;
  const battingCode =
    normalizeTeamCode(ball.battingTeam) ||
    (innings === 2 ? "AUS" : prevState.battingTeam || "IND");

  const over = ball.over !== undefined ? Number(ball.over) || 0 : prevState.over;
  const ballNum = ball.ball !== undefined ? Number(ball.ball) || 0 : prevState.ball;
  const oversDisplay =
    ball.overs !== undefined
      ? formatOversValue(ball.overs)
      : formatOversFromNumbers(over, ballNum);

  const nextTeams = {
    IND: { ...prevState.teams.IND },
    AUS: { ...prevState.teams.AUS },
  };

  let authoritativeSeq = prevState.authoritativeSeq || 0;
  const activeTeam = nextTeams[battingCode];

  // Handle nested ball.score object (e.g. { teamA: { ... }, teamB: { ... } })
  const updatedFromScoreObj =
    ball.score && typeof ball.score === "object"
      ? applyTeamContainers(ball.score, nextTeams)
      : false;

  if (updatedFromScoreObj) {
    authoritativeSeq = Math.max(authoritativeSeq, seq);
  } else if (ball.score && typeof ball.score === "object") {
    // Handle flat ball.score object like { runs, wickets, overs }
    nextTeams[battingCode] = extractTeamStats(ball.score, activeTeam);
    authoritativeSeq = Math.max(authoritativeSeq, seq);
  } else if (typeof ball.totalRuns === "number" || typeof ball.score === "number") {
    activeTeam.runs = ball.totalRuns ?? ball.score;
    if (typeof ball.totalWickets === "number" || typeof ball.wickets === "number") {
      activeTeam.wickets = ball.totalWickets ?? ball.wickets;
    }
    activeTeam.overs = oversDisplay;
    authoritativeSeq = Math.max(authoritativeSeq, seq);
  } else if (seq > authoritativeSeq) {
    activeTeam.runs += Number(ball.runs) || 0;
    if (isWicketBall(ball)) {
      activeTeam.wickets = Math.min(10, activeTeam.wickets + 1);
    }
    activeTeam.overs = oversDisplay;
  }

  return {
    ...prevState,
    innings,
    battingTeam: battingCode,
    over,
    ball: ballNum,
    oversDisplay,
    lastBallSeq: Math.max(prevState.lastBallSeq, seq),
    authoritativeSeq,
    teams: nextTeams,
  };
}

export function isWicketBall(ball) {
  if (!ball) return false;
  return Boolean(
    ball.isWicket ||
      ball.wicket ||
      ball.event === "WICKET" ||
      ball.outcome === "W" ||
      ball.outcome === "WICKET"
  );
}

export function calculateRunRate(runs, oversStr) {
  const numericRuns = Number(runs) || 0;
  if (!oversStr || typeof oversStr !== "string") return "0.00";
  const [ovPart, ballPart] = oversStr.split(".");
  const totalBalls = (Number(ovPart) || 0) * 6 + (Number(ballPart) || 0);
  if (totalBalls <= 0) return "0.00";
  return ((numericRuns / totalBalls) * 6).toFixed(2);
}

const EXTRA_TYPE_ALIASES = {
  wide: "wide",
  wd: "wide",
  "no-ball": "no-ball",
  noball: "no-ball",
  no_ball: "no-ball",
  nb: "no-ball",
  bye: "bye",
  byes: "bye",
  "leg-bye": "leg-bye",
  legbye: "leg-bye",
  leg_bye: "leg-bye",
  lb: "leg-bye",
};

function readFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function normalizeExtraType(ball) {
  const rawExtra =
    typeof ball?.extraType === "string"
      ? ball.extraType.trim().toLowerCase()
      : "";

  if (rawExtra && rawExtra !== "none") {
    return EXTRA_TYPE_ALIASES[rawExtra] || rawExtra;
  }
  if (ball?.isWide) return "wide";
  if (ball?.isNoBall) return "no-ball";
  if (ball?.isBye) return "bye";
  if (ball?.isLegBye) return "leg-bye";
  return "none";
}

function formatRunCount(runs) {
  return `${runs} run${runs === 1 ? "" : "s"}`;
}

function formatWicketSubtitle(wicketType) {
  if (typeof wicketType !== "string" || !wicketType.trim()) {
    return "Batter dismissed";
  }
  const cleanType = wicketType.trim().replace(/[-_]/g, " ");
  return `${cleanType.charAt(0).toUpperCase()}${cleanType.slice(1)} — batter dismissed`;
}

/**
 * Classify a delivery from its actual scoring fields.
 *
 * Boundaries are only awarded when the batter scored all 4/6 runs themselves
 * with no extras involved (for example, 4 byes or a six off a no-ball are not
 * classified as a boundary). Wides and no-balls are flagged as illegal balls.
 */
export function formatBallOutcome(ball) {
  const runs = Math.max(0, readFiniteNumber(ball?.runs) ?? 0);
  const wicket = isWicketBall(ball);
  const extraType = normalizeExtraType(ball);
  const hasExtraType = extraType !== "none";

  const rawExtras = readFiniteNumber(ball?.extras);
  const extras = Math.max(
    0,
    rawExtras ?? (hasExtraType ? runs : 0)
  );

  const rawBatsmanRuns = readFiniteNumber(ball?.batsmanRuns);
  const derivedBatsmanRuns = hasExtraType
    ? 0
    : Math.max(0, runs - extras);
  const batsmanRuns = Math.max(0, rawBatsmanRuns ?? derivedBatsmanRuns);
  const scoringRuns = rawBatsmanRuns ?? derivedBatsmanRuns;

  const isLegal = extraType !== "wide" && extraType !== "no-ball";
  const isBoundaryContext =
    !hasExtraType &&
    extras === 0 &&
    (rawBatsmanRuns !== null || rawExtras === null);
  const isSix =
    !wicket &&
    isBoundaryContext &&
    scoringRuns === 6 &&
    runs === 6;
  const isFour =
    !wicket &&
    isBoundaryContext &&
    scoringRuns === 4 &&
    runs === 4;

  const baseOutcome = {
    kind: "runs",
    runs,
    batsmanRuns,
    extras,
    extraType,
    isLegal,
    isWicket: wicket,
    isSix,
    isFour,
    isBoundary: isSix || isFour,
    isDot: !wicket && !hasExtraType && runs === 0,
    isExtra: hasExtraType,
  };

  const extraBadgeClass =
    "border border-dashed border-extra text-extra-ink bg-transparent";
  const neutralBadgeClass = "bg-bead text-navy border border-line";

  if (wicket) {
    return {
      ...baseOutcome,
      kind: "wicket",
      shortLabel: "W",
      title: "WICKET!",
      subtitle: formatWicketSubtitle(ball?.wicketType),
      badgeClass: "bg-ball text-white",
      highlightBorder: "border-ball/30 bg-ball/[0.04]",
      pillColor: "text-ball",
    };
  }

  if (extraType === "wide") {
    return {
      ...baseOutcome,
      kind: "wide",
      shortLabel: runs > 1 ? `${runs}Wd` : "Wd",
      title: "Wide",
      subtitle: `${formatRunCount(runs)} added · not a legal ball`,
      badgeClass: extraBadgeClass,
      highlightBorder: "border-extra/25 bg-extra/[0.04]",
      pillColor: "text-extra-ink",
    };
  }

  if (extraType === "no-ball") {
    return {
      ...baseOutcome,
      kind: "no-ball",
      shortLabel: runs > 1 ? `${runs}Nb` : "Nb",
      title: "No Ball",
      subtitle: `${formatRunCount(runs)} added · not a legal ball`,
      badgeClass: extraBadgeClass,
      highlightBorder: "border-extra/25 bg-extra/[0.04]",
      pillColor: "text-extra-ink",
    };
  }

  if (extraType === "bye") {
    return {
      ...baseOutcome,
      kind: "bye",
      shortLabel: runs > 0 ? `${runs}B` : "B",
      title: runs === 1 ? "Bye" : "Byes",
      subtitle: `${formatRunCount(runs)} · not credited to the batter`,
      badgeClass: extraBadgeClass,
      highlightBorder: "border-extra/25 bg-extra/[0.04]",
      pillColor: "text-extra-ink",
    };
  }

  if (extraType === "leg-bye") {
    return {
      ...baseOutcome,
      kind: "leg-bye",
      shortLabel: runs > 0 ? `${runs}LB` : "LB",
      title: runs === 1 ? "Leg Bye" : "Leg Byes",
      subtitle: `${formatRunCount(runs)} · off the pads`,
      badgeClass: extraBadgeClass,
      highlightBorder: "border-extra/25 bg-extra/[0.04]",
      pillColor: "text-extra-ink",
    };
  }

  if (hasExtraType) {
    const extraCode = extraType.slice(0, 2).toUpperCase();
    return {
      ...baseOutcome,
      kind: "extra",
      shortLabel: runs > 0 ? `${runs}${extraCode}` : extraCode,
      title: `Extra (${extraType})`,
      subtitle: `${formatRunCount(runs)} added as an extra`,
      badgeClass: extraBadgeClass,
      highlightBorder: "border-extra/25 bg-extra/[0.04]",
      pillColor: "text-extra-ink",
    };
  }

  if (isSix) {
    return {
      ...baseOutcome,
      kind: "six",
      shortLabel: "6",
      title: "SIX!",
      subtitle: "Maximum — launched over the boundary",
      badgeClass: "bg-six text-white",
      highlightBorder: "border-six/25 bg-six/[0.04]",
      pillColor: "text-six",
    };
  }

  if (isFour) {
    return {
      ...baseOutcome,
      kind: "four",
      shortLabel: "4",
      title: "FOUR!",
      subtitle: "Boundary — races away to the fence",
      badgeClass: "bg-four text-white",
      highlightBorder: "border-four/25 bg-four/[0.04]",
      pillColor: "text-four",
    };
  }

  if (runs === 0) {
    return {
      ...baseOutcome,
      kind: "dot",
      shortLabel: "0",
      title: "Dot Ball",
      subtitle: "No run — the bowler keeps it tight",
      badgeClass: neutralBadgeClass,
      highlightBorder: "border-line bg-white",
      pillColor: "text-navy",
    };
  }

  const runSubtitle =
    runs === 1
      ? "Strike rotated"
      : runs === 2
        ? "Placed into the gap for two"
        : runs === 3
          ? "Three — hard running between the wickets"
          : "Runs added to the total";

  return {
    ...baseOutcome,
    kind: "runs",
    shortLabel: String(runs),
    title: `${formatRunCount(runs)}`,
    subtitle: runSubtitle,
    badgeClass: neutralBadgeClass,
    highlightBorder: "border-line bg-white",
    pillColor: "text-navy",
  };
}

export function formatDeliveryOver(ball) {
  const over = Number.isFinite(Number(ball?.over)) ? Number(ball.over) : 0;
  const ballNum = Number.isFinite(Number(ball?.ball)) ? Number(ball.ball) : 0;
  return `${over}.${ballNum}`;
}

export function parseCommentaryPayload(
  commentaryPayload,
  { matchId, currentCycle } = {}
) {
  if (!commentaryPayload || typeof commentaryPayload !== "object") return null;

  if (
    matchId &&
    commentaryPayload.matchId &&
    commentaryPayload.matchId !== matchId
  ) {
    return null;
  }

  const seq = Number(commentaryPayload.seq);
  const commentary =
    typeof commentaryPayload.commentary === "string"
      ? commentaryPayload.commentary.trim()
      : "";

  if (!Number.isFinite(seq) || !commentary) return null;

  const hasPayloadCycle =
    commentaryPayload.cycle !== undefined && commentaryPayload.cycle !== null;
  const parsedCurrentCycle = Number(currentCycle);
  const cycle = hasPayloadCycle
    ? Number(commentaryPayload.cycle)
    : Number.isFinite(parsedCurrentCycle)
      ? parsedCurrentCycle
      : 1;

  if (!Number.isFinite(cycle)) return null;
  if (
    hasPayloadCycle &&
    Number.isFinite(parsedCurrentCycle) &&
    cycle !== parsedCurrentCycle
  ) {
    return null;
  }

  return {
    matchId: commentaryPayload.matchId || matchId,
    cycle,
    seq,
    commentary,
  };
}

export function applyCommentaryToBall(previousBalls, target, commentaryText) {
  if (!Array.isArray(previousBalls) || previousBalls.length === 0) {
    return previousBalls;
  }

  const isObj = typeof target === "object" && target !== null;
  const seq = Number(isObj ? target.seq : target);
  if (!Number.isFinite(seq)) return previousBalls;

  const targetMatchId = isObj ? target.matchId : undefined;
  const hasTargetCycle =
    isObj && target.cycle !== undefined && target.cycle !== null;
  const targetCycle = hasTargetCycle ? Number(target.cycle) : null;

  let changed = false;
  const updatedBalls = previousBalls.map((ball) => {
    if (!ball || Number(ball.seq) !== seq) return ball;
    if (targetMatchId && ball.matchId && ball.matchId !== targetMatchId) {
      return ball;
    }
    if (
      hasTargetCycle &&
      Number.isFinite(targetCycle) &&
      ball.cycle !== undefined &&
      ball.cycle !== null &&
      Number(ball.cycle) !== targetCycle
    ) {
      return ball;
    }
    if (ball.commentary === commentaryText) return ball;

    changed = true;
    return {
      ...ball,
      commentary: commentaryText,
    };
  });

  return changed ? updatedBalls : previousBalls;
}
