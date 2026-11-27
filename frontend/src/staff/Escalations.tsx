import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../shared/api";
import DecisionPanel from "./DecisionPanel";
import { Badge, Empty, ErrorBox, Spinner, ftime, money, useLoad } from "../shared/ui";

export default function Escalations() {
  const [tab, setTab] = useState<"open" | "done">("open");
  const { data, error, loading, reload } = useLoad(
    () => api("/api/staff/escalations"),
    [],
    15000
  );

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const open = data.filter((e: any) =>
    ["pending", "more_info"].includes(e.decision)
  );
  const list =
    tab === "open" ? open : data.filter((e: any) => !open.includes(e));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Escalations
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Refunds above ₹5,000 and customer handoffs wait here for a decision.
        </p>
      </header>

      <div className="flex gap-2" role="tablist">
        <button
          role="tab"
          aria-selected={tab === "open"}
          onClick={() => setTab("open")}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            tab === "open"
              ? "bg-teal-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50/50"
          }`}
        >
          Needs decision ({open.length})
        </button>
        <button
          role="tab"
          aria-selected={tab === "done"}
          onClick={() => setTab("done")}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            tab === "done"
              ? "bg-teal-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50/50"
          }`}
        >
          Decided
        </button>
      </div>

      {list.length === 0 ? (
        <Empty
          title={tab === "open" ? "Nothing waiting" : "No decisions yet"}
          hint={
            tab === "open" ? "New escalations will appear here." : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {list.map((e: any) => (
            <section
              key={e.id}
              className="rounded-2xl border border-slate-200 border-l-4 border-l-teal-600 bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    <Link
                      to={`/staff/tickets/${e.ticket_id}`}
                      className="hover:text-teal-700 hover:underline"
                    >
                      {e.ticket_subject}
                    </Link>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {e.customer_name} · {e.order_number ?? "no order"} ·{" "}
                    {ftime(e.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {e.refund_amount != null && (
                    <b className="text-lg font-bold text-slate-900">
                      {money(e.refund_amount)}
                    </b>
                  )}
                  <Badge value={e.decision} />
                  <Badge value={e.priority} />
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-700">{e.summary}</p>
              {e.internal_note && (
                <p className="mt-3 rounded-xl bg-teal-50/50 px-3.5 py-2 text-xs text-slate-600">
                  Note: {e.internal_note}
                </p>
              )}

              {["pending", "more_info"].includes(e.decision) && (
                <DecisionPanel
                  escalationId={e.id}
                  amount={e.refund_amount}
                  onDone={reload}
                />
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
