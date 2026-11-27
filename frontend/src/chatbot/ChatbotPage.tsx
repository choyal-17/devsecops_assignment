import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Headphones,
  MessageSquarePlus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { api, ApiError } from "../shared/api";
import ChatRichCards from "./ChatRichCards";
import { Spinner, ftime } from "../shared/ui";

type SessionRow = {
  id: number;
  title: string;
  last_message?: string;
  updated_at: string;
};

const TEMPLATE_SHORTCUTS = [
  { label: "Track an Order", prompt: "Show my recent orders", icon: Package },
  { label: "Request a Refund", prompt: "I want to request a refund", icon: RefreshCw },
  { label: "Browse Products", prompt: "Browse popular products", icon: ShoppingBag },
  { label: "Promo / Discount", prompt: "Do you have any discount codes?", icon: Tag },
  { label: "Return Policy", prompt: "What is your return policy?", icon: BookOpen },
  { label: "Human Specialist", prompt: "Connect me to a human specialist", icon: Headphones },
];

export default function ChatbotPage() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, busy]);

  async function init() {
    setLoading(true);
    try {
      const list = await api<SessionRow[]>("/api/chatbot/sessions");
      if (list.length > 0) {
        setSessions(list);
        await selectSession(list[0].id);
      } else {
        await handleNewSession();
      }
    } catch (e: any) {
      setErr(e?.message || "Failed to load chat.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    init();
  }, []); // eslint-disable-line

  async function selectSession(id: number) {
    setActiveId(id);
    const detail = await api(`/api/chatbot/sessions/${id}`);
    setMessages(detail.messages);
  }

  async function handleNewSession() {
    const created = await api("/api/chatbot/sessions", {
      method: "POST",
      body: { title: "New conversation" },
    });
    setSessions((prev) => [created.session, ...prev]);
    setActiveId(created.session.id);
    setMessages(created.messages);
  }

  async function handleDeleteSession(id: number) {
    await api(`/api/chatbot/sessions/${id}`, { method: "DELETE" });
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeId === id) {
      if (remaining.length > 0) {
        await selectSession(remaining[0].id);
      } else {
        await handleNewSession();
      }
    }
  }

  async function sendText(text: string) {
    const clean = text.trim();
    if (!clean || busy || !activeId) return;
    setInput("");
    setShowQuickMenu(false);
    setErr(null);
    setBusy(true);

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

    try {
      const res = await api(`/api/chatbot/sessions/${activeId}/messages`, {
        method: "POST",
        body: { content: clean },
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeId
            ? {
                ...s,
                title: res.session.title,
                last_message: res.assistantMessage.content,
                updated_at: new Date().toISOString(),
              }
            : s
        )
      );
    } catch (e: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setErr(
        e instanceof ApiError
          ? e.message
          : "Message failed to send. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    sendText(input);
  }

  if (loading) return <Spinner text="Starting Support Chat…" />;

  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[560px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Support Chat
          </h1>
          <p className="text-sm text-slate-500">
            Check orders, browse products, or request a refund.
          </p>
        </div>
        <button
          onClick={handleNewSession}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Chat
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-[240px_1fr]">
        <aside className="flex min-h-0 flex-col rounded-3xl border border-slate-200 bg-white/90 p-3.5 shadow-sm">
          <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Conversations
          </p>
          <div className="flex-1 space-y-1 overflow-y-auto">
            {sessions.map((s) => {
              const active = s.id === activeId;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition ${
                    active
                      ? "bg-teal-50 font-semibold text-teal-800"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <button
                    onClick={() => selectSession(s.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs">{s.title}</p>
                    <p className="mt-0.5 truncate text-[11px] font-normal text-slate-400">
                      {ftime(s.updated_at)}
                    </p>
                  </button>
                  <button
                    onClick={() => handleDeleteSession(s.id)}
                    title="Delete chat"
                    aria-label="Delete chat"
                    className="rounded-md p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)]">
          <div className="flex justify-center border-b border-slate-200 py-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-teal-50/60 px-3.5 py-1.5 text-xs font-semibold text-slate-800">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white">
                <Sparkles className="h-3 w-3" />
              </span>
              Support Assistant
            </span>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {messages.map((m) => {
              const isUser = m.role === "user";
              if (isUser) {
                return (
                  <div key={m.id} className="flex flex-col items-end">
                    <div className="max-w-[80%] rounded-2xl bg-[#292524] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words text-white">
                      {m.content}
                    </div>
                    <span className="mt-1 text-[11px] text-slate-400">
                      Read · {ftime(m.created_at)}
                    </span>
                  </div>
                );
              }

              return (
                <div key={m.id} className="flex flex-col items-start">
                  <div className="flex w-full items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                      <Sparkles className="h-3 w-3" />
                    </span>
                    <div className="min-w-0 flex-1 text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800">
                      {m.content}
                      <ChatRichCards
                        cardData={m.meta?.cardData}
                        onPrompt={sendText}
                      />
                    </div>
                  </div>

                  {Array.isArray(m.meta?.suggestedActions) &&
                    m.meta.suggestedActions.length > 0 && (
                      <div className="mt-2.5 ml-9 flex flex-wrap gap-1.5">
                        {m.meta.suggestedActions.map((act: string) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => sendText(act)}
                            className="rounded-full border border-slate-200/80 bg-teal-50/60 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-slate-200/70 hover:text-teal-800"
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
              <div className="flex items-center gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white">
                  <Sparkles className="h-3 w-3" />
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-2xl bg-teal-50 px-4 py-2.5">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.3s]" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {err && (
            <div className="mx-5 mb-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {err}
            </div>
          )}

          {showQuickMenu && (
            <div className="mx-5 mb-2 flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-teal-50/50 p-2.5">
              {TEMPLATE_SHORTCUTS.map(({ label, prompt }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => sendText(prompt)}
                  className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 hover:text-teal-700"
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 bg-white p-4">
            <form
              onSubmit={onSubmit}
              className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-2.5 py-2 shadow-2xs focus-within:border-teal-500"
            >
              <button
                type="button"
                onClick={() => setShowQuickMenu((s) => !s)}
                title="Quick actions"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 transition hover:bg-slate-200"
              >
                <Plus className="h-4 w-4" />
              </button>
              <input
                value={input}
                maxLength={2000}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
