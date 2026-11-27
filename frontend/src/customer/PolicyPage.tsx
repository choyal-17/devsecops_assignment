import { Link } from "react-router-dom";
import { BookOpen, Bot, CheckCircle2, Clock } from "lucide-react";
import { api } from "../shared/api";
import { ErrorBox, Spinner, useLoad } from "../shared/ui";

export default function PolicyPage() {
  const { data, error, loading, reload } = useLoad(() =>
    api<{ sections: any[] }>("/api/chatbot/policy")
  );

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Return & Refund Policy
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Return windows and eligibility rules across all product categories.
          </p>
        </div>
        <Link
          to="/chat"
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          <Bot className="h-4 w-4" />
          Ask Support Chat
        </Link>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {data!.sections.map((sec) => (
          <section
            key={sec.key}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <BookOpen className="h-4 w-4 text-teal-600" />
                  {sec.title}
                </h2>
                {sec.window_days !== null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                      sec.window_days === 0
                        ? "bg-red-50 text-red-700 ring-red-200"
                        : "bg-teal-50 text-teal-700 ring-slate-200"
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {sec.window_days === 0
                      ? "Non-returnable"
                      : `${sec.window_days}-day window`}
                  </span>
                )}
              </div>
              <ul className="mt-4 space-y-2 text-sm text-slate-600">
                {sec.rules.map((r: string) => (
                  <li key={r} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
