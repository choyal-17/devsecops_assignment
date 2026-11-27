import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowUp,
  Home,
  Maximize2,
  MessageSquare,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../shared/api";
import ChatRichCards from "./ChatRichCards";

export default function ChatWidget() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [quickInput, setQuickInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, busy, open]);

  if (loc.pathname.startsWith("/chat")) {
    return null;
  }

  async function ensureSession() {
    if (sessionId) return sessionId;
    setLoading(true);
    try {
      const sessions = await api("/api/chatbot/sessions");
      if (sessions.length > 0) {
        const detail = await api(`/api/chatbot/sessions/${sessions[0].id}`);
        setSessionId(detail.session.id);
        setMessages(detail.messages);
        return detail.session.id;
      }
      const created = await api("/api/chatbot/sessions", {
        method: "POST",
        body: { title: "Quick Support Chat" },
      });
      setSessionId(created.session.id);
      setMessages(created.messages);
      return created.session.id;
    } finally {
      setLoading(false);
    }
  }

  async function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next && !sessionId) {
      await ensureSession();
    }
  }

  async function startFreshChat() {
    setBusy(true);
    try {
      const created = await api("/api/chatbot/sessions", {
        method: "POST",
        body: { title: "Quick Support Chat" },
      });
      setSessionId(created.session.id);
      setMessages(created.messages);
    } finally {
      setBusy(false);
    }
  }

  async function sendText(text: string) {
    if (!text.trim() || busy) return;
    const clean = text.trim();
    setInput("");
    setQuickInput("");
    if (!open) setOpen(true);
    setBusy(true);
    try {
      const sid = await ensureSession();
      const tempId = Date.now();
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          role: "user",
          content: clean,
          created_at: new Date().toISOString(),
        },
      ]);
      const res = await api(`/api/chatbot/sessions/${sid}/messages`, {
        method: "POST",
        body: { content: clean },
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendText(input);
  }

  function handleQuickBarSubmit(e: FormEvent) {
    e.preventDefault();
    if (!quickInput.trim()) {
      toggleOpen();
      return;
    }
    sendText(quickInput);
  }

  return (
    <div className="fixed right-5 bottom-20 z-40 flex flex-col items-end md:bottom-5">
      {open && (
        <div className="mb-3 flex h-[540px] w-[390px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
            <button
              type="button"
              onClick={startFreshChat}
              title="Back to Main Menu"
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-teal-50 hover:text-teal-700"
            >
              <Home className="h-4 w-4" />
            </button>

            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-teal-50/60 px-3 py-1 text-xs font-semibold text-slate-800">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-teal-600 text-white">
                <Sparkles className="h-2.5 w-2.5" />
              </span>
              Support Assistant
            </span>

            <div className="flex items-center gap-1">
              <Link
                to="/chat"
                onClick={() => setOpen(false)}
                title="Expand to full chat"
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-teal-50 hover:text-teal-700"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close chatbot"
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-teal-50 hover:text-teal-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto bg-white p-4">
            {loading && (
              <p className="py-10 text-center text-xs text-slate-400">
                Connecting to Support Assistant…
              </p>
            )}
            {messages.map((m) => {
              const isUser = m.role === "user";
              if (isUser) {
                return (
                  <div key={m.id} className="flex flex-col items-end">
                    <div className="max-w-[84%] rounded-2xl bg-[#292524] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words text-white">
                      {m.content}
                    </div>
                    <span className="mt-1 text-[10px] text-slate-400">
                      Read
                    </span>
                  </div>
                );
              }

              return (
                <div key={m.id} className="flex flex-col items-start">
                  <div className="flex w-full items-start gap-2">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                      <Sparkles className="h-3 w-3" />
                    </span>
                    <div className="min-w-0 flex-1 text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800">
                      {m.content}
                      <ChatRichCards
                        cardData={m.meta?.cardData}
                        onPrompt={sendText}
                        onNavigate={() => setOpen(false)}
                      />
                    </div>
                  </div>
                  {Array.isArray(m.meta?.suggestedActions) &&
                    m.meta.suggestedActions.length > 0 && (
                      <div className="mt-2 ml-8 flex flex-wrap gap-1.5">
                        {m.meta.suggestedActions.map((act: string) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => sendText(act)}
                            className="rounded-full border border-slate-200/80 bg-teal-50/50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-teal-300 hover:bg-slate-200/70 hover:text-teal-800"
                          >
                            {act}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            })}
            {busy && (
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white">
                  <Sparkles className="h-3 w-3" />
                </span>
                <div className="inline-flex items-center gap-1 rounded-2xl bg-teal-50 px-3 py-2">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.3s]" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-slate-200 bg-white p-3">
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-2xs focus-within:border-teal-500"
            >
              <button
                type="button"
                onClick={startFreshChat}
                title="Show quick menu"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 transition hover:bg-slate-200"
              >
                <Plus className="h-4 w-4" />
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2.5">
        {!open && (
          <form
            onSubmit={handleQuickBarSubmit}
            className="hidden items-center gap-2 rounded-full border border-slate-200/80 bg-white py-1.5 pr-1.5 pl-4 shadow-lg shadow-orange-950/5 sm:flex"
          >
            <input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Write a message..."
              className="w-40 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send quick message"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-50 text-teal-700 transition hover:bg-teal-600 hover:text-white"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        <button
          onClick={toggleOpen}
          aria-label={open ? "Close Support Chat" : "Open Support Chat"}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-white shadow-lg shadow-teal-600/30 transition hover:scale-105 hover:bg-teal-700"
        >
          {open ? (
            <X className="h-5 w-5" />
          ) : (
            <MessageSquare className="h-5 w-5" />
          )}
        </button>
      </div>
    </div>
  );
}
