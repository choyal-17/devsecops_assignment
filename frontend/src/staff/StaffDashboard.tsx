import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { api } from "../shared/api";
import { Badge, Empty, ErrorBox, Spinner, ftime, useLoad } from "../shared/ui";

export default function StaffDashboard() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDq(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const stats = useLoad(() => api("/api/staff/stats"), [], 15000);
  const list = useLoad(
    () =>
      api(
        `/api/staff/tickets?${new URLSearchParams({
          ...(dq && { q: dq }),
          ...(status && { status }),
          ...(priority && { priority }),
        })}`
      ),
    [dq, status, priority],
    15000
  );
  const s = stats.data;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Ticket Queue
        </h1>
        {s && (
          <p className="mt-1 text-sm text-slate-500">
            {s.total} total · {s.by_status.open ?? 0} open ·{" "}
            {s.pending_escalations} awaiting a decision
          </p>
        )}
      </header>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs md:grid-cols-[2fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search subject, customer, email or #id"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search tickets"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Status"
          className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
        >
          <option value="">All statuses</option>
          {[
            "open",
            "in_progress",
            "waiting_customer",
            "escalated",
            "resolved",
            "closed",
          ].map((v) => (
            <option key={v} value={v}>
              {v.replace("_", " ")}
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          aria-label="Priority"
          className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
        >
          <option value="">All priorities</option>
          {["urgent", "high", "medium", "low"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>

      {list.loading ? (
        <Spinner />
      ) : list.error ? (
        <ErrorBox error={list.error} retry={list.reload} />
      ) : list.data!.length === 0 ? (
        <Empty title="No tickets match" hint="Try clearing the filters." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-teal-50/40 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data!.map((t: any) => (
                <tr
                  key={t.id}
                  tabIndex={0}
                  onClick={() => nav(`/staff/tickets/${t.id}`)}
                  onKeyDown={(e) =>
                    e.key === "Enter" && nav(`/staff/tickets/${t.id}`)
                  }
                  className="cursor-pointer transition hover:bg-teal-50/50"
                >
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                    #{t.id}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-slate-900">
                      {t.subject}
                    </span>
                    {t.order_number && (
                      <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 font-mono text-xs text-teal-700">
                        {t.order_number}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {t.customer_name}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge value={t.priority} />
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge value={t.status} />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {ftime(t.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
