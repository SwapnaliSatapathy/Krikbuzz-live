import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  AlertCircle,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  Send,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { MATCHES_API_BASE } from "../config/api";

const MAX_MESSAGE_LENGTH = 500;
const API_BASE_URL = MATCHES_API_BASE;

const AVATAR_TONES = [
  "bg-four/10 text-four",
  "bg-six/10 text-six",
  "bg-ball/10 text-ball",
  "bg-extra/10 text-extra-ink",
  "bg-success/10 text-success",
  "bg-flood text-navy",
];

function getAvatarTone(name) {
  const raw = String(name || "Fan");
  let hash = 0;
  for (let index = 0; index < raw.length; index += 1) {
    hash = (hash * 31 + raw.charCodeAt(index)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getInitials(name) {
  const parts = String(name || "Fan")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "F";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMessageTime(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return "--:--";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function normalizeChatMessage(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = raw._id || raw.id;
  const text = typeof raw.message === "string" ? raw.message : raw.text;
  if (!id || typeof text !== "string") return null;

  return {
    id: String(id),
    userId: raw.userId !== undefined && raw.userId !== null ? String(raw.userId) : null,
    username: raw.username || "Fan",
    text,
    timestamp: formatMessageTime(raw.createdAt || raw.timestamp),
  };
}

function appendUniqueMessage(previousMessages, incomingRaw) {
  const normalized = normalizeChatMessage(incomingRaw);
  if (!normalized) return previousMessages;
  if (previousMessages.some((msg) => msg.id === normalized.id)) {
    return previousMessages;
  }
  return [...previousMessages, normalized];
}

function getChatErrorMessage(error, fallbackMessage) {
  const status = error?.response?.status;
  if (status === 401) return "Login required.";
  if (status === 422) return "Message blocked by moderation.";
  if (status === 429) return "Too many messages; wait before sending again.";
  return fallbackMessage;
}

export default function FanChat({ socket, matchId = "demo" }) {
  const { token, user, isAuthenticated, isAuthLoading } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const listContainerRef = useRef(null);
  const listEndRef = useRef(null);
  const shouldScrollRef = useRef(false);

  const currentUserId = user?.id !== undefined && user?.id !== null ? String(user.id) : null;
  const currentUserName = user?.name || null;

  const isOwnMessage = useCallback(
    (msg) => {
      if (msg?.userId && currentUserId) {
        return String(msg.userId) === currentUserId;
      }
      return Boolean(currentUserName) && msg?.username === currentUserName;
    },
    [currentUserId, currentUserName]
  );

  const scrollToBottom = useCallback((behavior = "smooth") => {
    listEndRef.current?.scrollIntoView({ behavior, block: "nearest" });
  }, []);

  useEffect(() => {
    if (shouldScrollRef.current) {
      scrollToBottom("smooth");
      shouldScrollRef.current = false;
    }
  }, [messages, scrollToBottom]);

  // Fetch latest 50 messages when authenticated
  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !token) {
      return undefined;
    }

    let active = true;
    const controller = new AbortController();

    const fetchChatHistory = async () => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await axios.get(`${API_BASE_URL}/${matchId}/chat`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!active) return;

        const rawMessages = Array.isArray(response.data?.messages)
          ? response.data.messages
          : [];
        const normalized = rawMessages
          .map(normalizeChatMessage)
          .filter(Boolean)
          .slice(-50);

        shouldScrollRef.current = normalized.length > 0;
        setMessages(normalized);
      } catch (error) {
        if (!active || axios.isCancel(error)) return;
        setMessages([]);
        setErrorMessage(
          getChatErrorMessage(error, "Unable to load chat history.")
        );
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    fetchChatHistory();

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId, token, isAuthenticated, isAuthLoading]);

  // Subscribe to real-time chat_message events on the existing Socket.IO connection
  useEffect(() => {
    if (!socket) return undefined;

    const handleIncomingChat = (payload) => {
      if (!payload) return;
      if (payload.matchId && payload.matchId !== matchId) return;

      const container = listContainerRef.current;
      const isNearBottom = container
        ? container.scrollHeight - container.scrollTop - container.clientHeight < 96
        : true;

      if (isNearBottom) {
        shouldScrollRef.current = true;
      }

      setMessages((prev) => appendUniqueMessage(prev, payload));
    };

    socket.on("chat_message", handleIncomingChat);

    return () => {
      socket.off("chat_message", handleIncomingChat);
    };
  }, [socket, matchId]);

  const displayedMessages = isAuthenticated ? messages : [];
  const displayedError = isAuthenticated ? errorMessage : null;
  const trimmedDraft = draft.trim();
  const charCount = draft.length;
  const isOverLimit = charCount > MAX_MESSAGE_LENGTH;
  const canSend =
    isAuthenticated && trimmedDraft.length > 0 && !isOverLimit && !isSending;

  const counterColorClass = isOverLimit
    ? "text-ball"
    : charCount >= 450
      ? "text-extra-ink"
      : "text-muted";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSend) return;

    if (!isAuthenticated || !token) {
      setErrorMessage("Login required.");
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/${matchId}/chat`,
        { message: trimmedDraft },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const confirmedChat = response.data?.chat;
      if (confirmedChat) {
        shouldScrollRef.current = true;
        setMessages((prev) => appendUniqueMessage(prev, confirmedChat));
      }
      setDraft("");
    } catch (error) {
      setErrorMessage(getChatErrorMessage(error, "Message could not be sent."));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section aria-label="Fan Chat" className="card flex flex-col overflow-hidden">
      {/* Navy header band */}
      <div className="flex items-center justify-between gap-3 bg-navy px-5 py-4 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-flood text-navy">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold leading-none text-white">
              Fan chat
            </h2>
            <p className="mt-1 truncate text-xs text-white/60">
              Live supporter lounge
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/80 tabular">
          <span className="h-1.5 w-1.5 rounded-full bg-flood" aria-hidden="true" />
          {displayedMessages.length}{" "}
          {displayedMessages.length === 1 ? "msg" : "msgs"}
        </span>
      </div>

      {/* Message list */}
      <div
        ref={listContainerRef}
        className="h-[340px] min-h-[240px] max-h-[50vh] space-y-3 overflow-y-auto px-3.5 py-4 sm:px-5 lg:h-[340px] lg:max-h-none"
      >
        {isAuthLoading || isLoading ? (
          <div className="space-y-3" aria-label="Loading chat messages">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className={`flex items-start gap-2.5 ${
                  item % 2 === 1 ? "flex-row-reverse" : ""
                }`}
              >
                <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-line/70" />
                <div className="max-w-[78%] flex-1 animate-pulse rounded-2xl bg-line/50 p-3">
                  <div className="h-3 w-20 rounded bg-line" />
                  <div className="mt-2 h-3.5 w-4/5 rounded bg-line/80" />
                </div>
              </div>
            ))}
          </div>
        ) : !isAuthenticated ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-navy">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-navy">
              Sign in to join Fan Chat
            </p>
            <p className="mt-1 max-w-[250px] text-xs leading-relaxed text-muted">
              Log in or create a free fan account to view live chat and cheer
              with other supporters.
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
        ) : displayedMessages.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-navy">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-navy">
              No fan messages yet
            </p>
            <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-muted">
              Start the conversation and cheer on your team below.
            </p>
          </div>
        ) : (
          displayedMessages.map((msg) => {
            const own = isOwnMessage(msg);
            if (own) {
              return (
                <article
                  key={msg.id}
                  className="animate-ball-in flex justify-end"
                >
                  <div className="max-w-[85%]">
                    <div className="mb-1 flex items-center justify-end gap-2 text-[11px] text-muted">
                      <span className="font-bold text-navy">You</span>
                      <time className="tabular">{msg.timestamp}</time>
                    </div>
                    <div className="rounded-2xl rounded-br-sm bg-navy px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-[0_10px_20px_-14px_rgba(7,23,46,0.8)]">
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                  </div>
                </article>
              );
            }

            return (
              <article
                key={msg.id}
                className="animate-ball-in flex items-start gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold leading-none ${getAvatarTone(
                    msg.username
                  )}`}
                >
                  {getInitials(msg.username)}
                </span>
                <div className="min-w-0 max-w-[82%]">
                  <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[11px]">
                    <span className="truncate font-bold text-navy">
                      {msg.username}
                    </span>
                    <time className="text-muted tabular">{msg.timestamp}</time>
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-line bg-paper px-3.5 py-2.5 text-sm leading-relaxed text-navy">
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                </div>
              </article>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Error notice */}
      {displayedError && (
        <div
          role="alert"
          className="mx-3.5 mt-1 flex items-center gap-2 rounded-xl border border-ball/25 bg-ball/[0.06] px-3 py-2 text-xs font-medium text-ball-dark sm:mx-5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-ball" aria-hidden="true" />
          <span>{displayedError}</span>
        </div>
      )}

      {/* Message input form */}
      <form
        onSubmit={handleSubmit}
        className="mt-3 border-t border-line bg-white px-3.5 pb-4 pt-3.5 sm:px-5"
      >
        <label htmlFor="fan-chat-input" className="sr-only">
          Send a fan chat message
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="fan-chat-input"
            rows={2}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={isSending || !isAuthenticated}
            onChange={(e) => {
              setDraft(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder={
              isAuthenticated
                ? "Share your reaction to the match..."
                : "Log in to send a message..."
            }
            className="field min-h-[64px] resize-none py-2.5"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="btn btn-primary h-11 min-h-11 shrink-0 px-3.5"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isSending ? "Sending" : "Send"}
            </span>
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px]">
          <span className="text-muted">Press Enter to send</span>
          <span
            aria-live="polite"
            className={`font-semibold tabular ${counterColorClass}`}
          >
            {charCount}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
      </form>
    </section>
  );
}
