import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { ApiError } from "./api";

export const money = (n: number) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const fdate = (s?: string | null) =>
  s
    ? new Date(s.length === 10 ? s + "T00:00:00" : s).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export const ftime = (s: string) =>
  new Date(s).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

export const label = (s: string) => s.replace(/_/g, " ");

const BADGE_CLASSES: Record<string, string> = {
  open: "bg-teal-50 text-teal-700 ring-teal-200",
  in_progress: "bg-blue-50 text-blue-700 ring-blue-200",
  waiting_customer: "bg-amber-50 text-amber-800 ring-amber-200",
  escalated: "bg-amber-50 text-amber-800 ring-amber-200",
  resolved: "bg-green-50 text-green-700 ring-green-200",
  closed: "bg-slate-100 text-slate-600 ring-slate-200",
  pending_review: "bg-amber-50 text-amber-800 ring-amber-200",
  processed: "bg-green-50 text-green-700 ring-green-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-green-50 text-green-700 ring-green-200",
  more_info: "bg-amber-50 text-amber-800 ring-amber-200",
  low: "bg-slate-100 text-slate-600 ring-slate-200",
  medium: "bg-teal-50 text-teal-700 ring-teal-200",
  high: "bg-amber-50 text-amber-800 ring-amber-200",
  urgent: "bg-red-50 text-red-700 ring-red-200",
  delivered: "bg-green-50 text-green-700 ring-green-200",
  shipped: "bg-blue-50 text-blue-700 ring-blue-200",
  placed: "bg-teal-50 text-teal-700 ring-teal-200",
  cancelled: "bg-red-50 text-red-700 ring-red-200",
};

export function Badge({ value }: { value: string }) {
  const cls =
    BADGE_CLASSES[value] ?? "bg-slate-100 text-slate-600 ring-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset whitespace-nowrap ${cls}`}
    >
      {label(value)}
    </span>
  );
}

export function Spinner({ text = "Loading…" }: { text?: string }) {
  return (
    <div
      className="flex items-center justify-center gap-2.5 py-20 text-sm font-medium text-slate-500"
      role="status"
    >
      <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
      <span>{text}</span>
    </div>
  );
}

export function Empty({
  title,
  hint,
  to,
  cta,
}: {
  title: string;
  hint?: string;
  to?: string;
  cta?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {to && cta && (
        <Link
          to={to}
          className="mt-4 inline-flex items-center justify-center rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
        >
          {cta}
        </Link>
      )}
    </div>
  );
}

export function ErrorBox({
  error,
  retry,
}: {
  error: ApiError | Error;
  retry?: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      role="alert"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
        <span>
          <strong>Couldn't load this.</strong> {error.message}
        </span>
      </div>
      {retry && (
        <button
          onClick={retry}
          className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function useLoad<T>(
  fn: () => Promise<T>,
  deps: any[] = [],
  pollMs = 0
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setData(await fn());
      setError(null);
    } catch (e: any) {
      if (!silent) setError(e);
    } finally {
      setLoading(false);
    }
  }, deps); // eslint-disable-line

  useEffect(() => {
    run();
    if (pollMs) {
      const t = setInterval(() => run(true), pollMs);
      return () => clearInterval(t);
    }
  }, [run, pollMs]);

  return { data, error, loading, reload: () => run(), setData };
}

export function RefundTrack({ status }: { status: string }) {
  const steps = [
    { label: "Requested", state: "done" },
    {
      label:
        status === "pending_review" ? "Specialist review" : "Checks passed",
      state: status === "pending_review" ? "now" : "done",
    },
    {
      label: status === "rejected" ? "Rejected" : "Refund sent",
      state:
        status === "processed"
          ? "done"
          : status === "rejected"
          ? "bad"
          : "todo",
    },
  ];

  return (
    <ol
      className="mt-3 grid grid-cols-3 gap-2"
      aria-label={`Refund progress: ${label(status)}`}
    >
      {steps.map((s) => (
        <li key={s.label} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            {s.state === "done" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
            )}
            {s.state === "now" && (
              <Clock className="h-4 w-4 shrink-0 text-amber-600" />
            )}
            {s.state === "bad" && (
              <XCircle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            {s.state === "todo" && (
              <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 bg-white" />
            )}
            <span
              className={`h-0.5 flex-1 rounded ${
                s.state === "done"
                  ? "bg-green-500"
                  : s.state === "now"
                  ? "bg-amber-300"
                  : s.state === "bad"
                  ? "bg-red-400"
                  : "bg-slate-200"
              }`}
            />
          </div>
          <span
            className={`text-xs ${
              s.state === "done"
                ? "font-medium text-slate-800"
                : s.state === "now"
                ? "font-semibold text-amber-700"
                : s.state === "bad"
                ? "font-semibold text-red-700"
                : "text-slate-400"
            }`}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}
