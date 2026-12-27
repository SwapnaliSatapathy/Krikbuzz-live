import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  AlertCircle,
  Loader2,
  Lock,
  LogIn,
  Send,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { MATCHES_API_BASE } from "../config/api";

const API_BASE_URL = MATCHES_API_BASE;
const MAX_QUESTION_LENGTH = 500;

const SUGGESTED_QUESTIONS = [
  "How is India performing?",
  "How many wickets have fallen?",
  "How many boundaries have been hit?",
  "What happened in the last few deliveries?",
  "How many runs were scored in the current over?",
];

function getAskErrorMessage(error) {
  const status = error?.response?.status;
  if (status === 400) {
    return (
      error?.response?.data?.message ||
      "Invalid question. Please enter a clear question about the match."
    );
  }
  if (status === 401) {
    return "Your session has expired. Please log in again.";
  }
  if (status === 404) {
    return "Match not found.";
  }
  if (status === 429) {
    return "Too many questions right now. Please wait a moment before asking again.";
  }
  if (status === 503) {
    return "AI is temporarily unavailable. Please try again shortly.";
  }
  return (
    error?.response?.data?.message ||
    "Unable to get an answer right now. Please try again."
  );
}

function AiAvatar() {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ball font-sans text-[11px] font-extrabold leading-none tracking-wide text-white"
    >
      AI
    </span>
  );
}

export default function AskMatch({ matchId = "demo" }) {
  const { token, isAuthenticated, isAuthLoading } = useAuth();
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const listEndRef = useRef(null);
  const nextIdRef = useRef(0);

  useEffect(() => {
    if (messages.length > 0 || isAsking) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [messages, isAsking]);

  const trimmedQuestion = question.trim();
  const charCount = question.length;
  const isOverLimit = charCount > MAX_QUESTION_LENGTH;
  const canSubmit =
    isAuthenticated &&
    trimmedQuestion.length > 0 &&
    !isOverLimit &&
    !isAsking;

  const counterColorClass = isOverLimit
    ? "text-ball"
    : charCount >= 450
      ? "text-extra-ink"
      : "text-muted";

  const submitQuestion = async (rawText) => {
    const cleanQuestion = rawText.trim();
    if (!cleanQuestion || cleanQuestion.length > MAX_QUESTION_LENGTH) return;
    if (!isAuthenticated || !token || isAsking) return;

    nextIdRef.current += 1;
    const userMessageId = `q-${nextIdRef.current}`;

    setQuestion("");
    setErrorMessage(null);
    setIsAsking(true);
    setMessages((prev) => [
      ...prev,
      {
        id: userMessageId,
        role: "user",
        text: cleanQuestion,
      },
    ]);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/${matchId}/ask`,
        { question: cleanQuestion },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = response.data || {};
      const answerText =
        typeof data.answer === "string" && data.answer.trim()
          ? data.answer.trim()
          : "No answer returned for this question.";

      nextIdRef.current += 1;
      const aiMessageId = `a-${nextIdRef.current}`;
      setMessages((prev) => [
        ...prev,
        {
          id: aiMessageId,
          role: "ai",
          text: answerText,
          supported: data.supported !== false,
        },
      ]);
    } catch (error) {
      setErrorMessage(getAskErrorMessage(error));
    } finally {
      setIsAsking(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    submitQuestion(question);
  };

  const handleSuggestionClick = (suggestion) => {
    if (!isAuthenticated || isAsking) return;
    setQuestion(suggestion);
    submitQuestion(suggestion);
  };

  return (
    <section
      aria-label="Ask the Match AI"
      className="card flex flex-col overflow-hidden"
    >
      {/* Navy header band */}
      <div className="flex items-center justify-between gap-3 bg-navy px-5 py-4 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-flood text-navy">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-bold leading-none text-white">
                Ask the match
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-flood/50 px-2 py-0.5 text-[10px] font-extrabold uppercase leading-none tracking-[0.12em] text-flood">
                AI
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-white/60">
              Grounded in live match &amp; ball-by-ball data
            </p>
          </div>
        </div>
      </div>

      {/* Body */}
      {isAuthLoading ? (
        <div
          className="h-[340px] min-h-[240px] max-h-[50vh] space-y-3 overflow-hidden px-3.5 py-4 sm:px-5 lg:h-[340px] lg:max-h-none"
          aria-label="Loading Ask the Match"
        >
          <div className="flex justify-end">
            <div className="h-14 w-2/3 animate-pulse rounded-2xl rounded-br-sm bg-line/60" />
          </div>
          <div className="flex items-start gap-2.5">
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-line/70" />
            <div className="h-24 w-4/5 animate-pulse rounded-2xl rounded-tl-sm bg-line/50" />
          </div>
          <div className="flex justify-end">
            <div className="h-12 w-1/2 animate-pulse rounded-2xl rounded-br-sm bg-line/60" />
          </div>
        </div>
      ) : !isAuthenticated ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center px-4 py-9 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-navy">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-bold text-navy">
            Sign in to ask the Match AI
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
            Log in or create a fan account to ask questions about match stats,
            wickets, boundaries, and recent deliveries.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link to="/login" className="btn btn-primary btn-sm">
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Log in
            </Link>
            <Link to="/signup" className="btn btn-secondary btn-sm">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Sign up
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          {/*  conversation thread */}
          <div className="h-[340px] min-h-[240px] max-h-[50vh] space-y-3.5 overflow-y-auto px-3.5 py-4 sm:px-5 lg:h-[340px] lg:max-h-none">
            {messages.length === 0 && !isAsking ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-ball">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-bold text-navy">
                  Ask anything about the live match
                </p>
                <p className="mt-1 max-w-[250px] text-xs leading-relaxed text-muted">
                  Pick a suggested question below or type your own to get an
                  instant AI answer from the match data.
                </p>
              </div>
            ) : (
              messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="animate-ball-in flex justify-end">
                    <div className="max-w-[85%]">
                      <p className="mb-1 text-right text-[11px] font-bold text-navy">
                        You
                      </p>
                      <div className="rounded-2xl rounded-br-sm bg-navy px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-[0_10px_20px_-14px_rgba(7,23,46,0.8)]">
                        <p className="whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="animate-ball-in flex items-start gap-2.5"
                  >
                    <AiAvatar />
                    <div className="min-w-0 max-w-[86%]">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span className="eyebrow text-[10px] text-muted">
                          Match AI
                        </span>
                        {msg.supported === false && (
                          <span className="rounded-full border border-extra/30 bg-extra/[0.08] px-2 py-0.5 text-[10px] font-bold leading-none text-extra-ink">
                            Not in match data
                          </span>
                        )}
                      </div>
                      <div
                        className={`rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-sm leading-relaxed shadow-[0_8px_18px_-16px_rgba(7,23,46,0.5)] ${
                          msg.supported === false
                            ? "border-extra/30 bg-extra/[0.06] text-extra-ink"
                            : "border-line bg-white text-navy"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              )
            )}

            {isAsking && (
              <div className="flex items-start gap-2.5">
                <AiAvatar />
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-2.5 text-xs font-medium text-navy shadow-[0_8px_18px_-16px_rgba(7,23,46,0.5)]">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-ball"
                    aria-hidden="true"
                  />
                  <span>Analysing match data...</span>
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Error notice */}
          {errorMessage && (
            <div
              role="alert"
              className="mx-3.5 mb-1 flex items-center gap-2 rounded-xl border border-ball/25 bg-ball/[0.06] px-3 py-2 text-xs font-medium text-ball-dark sm:mx-5"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 text-ball"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Suggested questions */}
          <div className="border-t border-line px-3.5 pb-1 pt-3.5 sm:px-5">
            <p className="eyebrow mb-2 text-[10px] text-muted">
              Suggested questions
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={isAsking}
                  onClick={() => handleSuggestionClick(item)}
                  className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-3 text-xs font-semibold text-navy transition-colors hover:border-navy/40 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Input form */}
          <form
            onSubmit={handleSubmit}
            className="mt-3 border-t border-line px-3.5 pb-4 pt-3.5 sm:px-5"
          >
            <label htmlFor="ask-match-input" className="sr-only">
              Ask a question about the match
            </label>
            <div className="flex items-end gap-2">
              <textarea
                id="ask-match-input"
                rows={2}
                value={question}
                maxLength={MAX_QUESTION_LENGTH}
                disabled={isAsking}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="Ask about score, wickets, boundaries, or recent balls..."
                className="field min-h-[64px] resize-none py-2.5"
              />
              <button
                type="submit"
                disabled={!canSubmit}
                aria-label="Ask Match AI"
                className="btn btn-navy h-11 min-h-11 shrink-0 px-4"
              >
                {isAsking ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isAsking ? "Asking" : "Ask"}
                </span>
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="text-muted">Press Enter to ask</span>
              <span
                aria-live="polite"
                className={`font-semibold tabular ${counterColorClass}`}
              >
                {charCount}/{MAX_QUESTION_LENGTH}
              </span>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
