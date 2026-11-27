import { useEffect, useRef } from "react";
import { ShieldCheck, Sparkles } from "lucide-react";
import { ftime } from "./ui";

const WHO: Record<string, string> = {
  customer: "You",
  agent: "Support Assistant",
  staff: "Support Specialist",
  system: "System",
};

const INDICATOR_META: Record<string, { label: string; cls: string }> = {
  refund_processed: {
    label: "Refund processed",
    cls: "bg-green-50 text-green-700 ring-green-200",
  },
  escalated: {
    label: "Sent to specialist",
    cls: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  refund_rejected: {
    label: "Rejected",
    cls: "bg-red-50 text-red-700 ring-red-200",
  },
  needs_order_id: {
    label: "Order ID needed",
    cls: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  order_not_found: {
    label: "Order not found",
    cls: "bg-red-50 text-red-700 ring-red-200",
  },
  refund_exists: {
    label: "Refund already exists",
    cls: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  refund_approved: {
    label: "Refund approved",
    cls: "bg-green-50 text-green-700 ring-green-200",
  },
  needs_info: {
    label: "More info needed",
    cls: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  error: {
    label: "Action not completed",
    cls: "bg-red-50 text-red-700 ring-red-200",
  },
  order_status: {
    label: "Order status",
    cls: "bg-teal-50 text-teal-700 ring-slate-200",
  },
  policy: {
    label: "Policy",
    cls: "bg-teal-50 text-teal-700 ring-slate-200",
  },
};

export default function Thread({
  messages,
  pending,
  staffView = false,
}: {
  messages: any[];
  pending?: boolean;
  staffView?: boolean;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length, pending]);

  const mineTypes = staffView ? ["staff"] : ["customer"];

  return (
    <div
      className="flex max-h-[60vh] min-h-[260px] flex-col gap-4 overflow-y-auto bg-white px-5 py-5"
      aria-live="polite"
    >
      {messages.length === 0 && (
        <p className="text-center text-sm text-slate-400">No messages yet.</p>
      )}
      {messages.map((m) => {
        const isMe = mineTypes.includes(m.sender_type);
        const isStaffMsg = m.sender_type === "staff" && !isMe;
        const ind = m.meta?.indicator
          ? INDICATOR_META[m.meta.indicator]
          : null;

        if (isMe) {
          return (
            <div key={m.id} className="flex max-w-[82%] flex-col items-end self-end">
              <div className="rounded-2xl bg-[#292524] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words text-white">
                {m.content}
              </div>
              <span className="mt-1 text-[11px] text-slate-400">
                Read · {ftime(m.created_at)}
              </span>
            </div>
          );
        }

        return (
          <div key={m.id} className="flex max-w-[86%] items-start gap-2.5 self-start">
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                isStaffMsg
                  ? "bg-amber-100 text-amber-700"
                  : "bg-teal-600 text-white"
              }`}
            >
              {isStaffMsg ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
            </span>
            <div className="flex flex-col items-start">
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  isStaffMsg
                    ? "border border-amber-200 bg-amber-50 text-slate-900"
                    : "bg-teal-50/40 text-slate-800"
                }`}
              >
                {m.content}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-[11px] text-slate-400">
                <span className="font-medium text-slate-500">
                  {WHO[m.sender_type] ?? m.sender_type}
                </span>
                <span>· {ftime(m.created_at)}</span>
                {ind && (
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${ind.cls}`}
                  >
                    {ind.label}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {pending && (
        <div className="flex items-center gap-2 self-start">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white">
            <Sparkles className="h-3 w-3" />
          </span>
          <div className="flex items-center gap-1 rounded-2xl bg-teal-50 px-3.5 py-2.5">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.15s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0.3s]" />
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
