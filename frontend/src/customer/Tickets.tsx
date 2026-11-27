import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { api, ApiError } from "../shared/api";
import { Badge, Empty, ErrorBox, Spinner, fdate, useLoad } from "../shared/ui";

export function TicketsList() {
  const { data, error, loading, reload } = useLoad(() => api("/api/tickets"));
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Your tickets
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track ongoing support conversations and specialist escalations.
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
          to="/tickets/new"
        >
          <Plus className="h-4 w-4" /> New ticket
        </Link>
      </header>

      {data!.length === 0 ? (
        <Empty
          title="No tickets yet"
          hint="Your conversations with support will appear here."
          to="/tickets/new"
          cta="Start a ticket"
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <ul className="divide-y divide-slate-100">
            {data!.map((t: any) => (
              <li key={t.id}>
                <Link
                  to={`/tickets/${t.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-teal-50/40"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {t.subject}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      #{t.id} · {t.category.replace("_", " ")} ·{" "}
                      {fdate(t.updated_at)}
                    </p>
                  </div>
                  <Badge value={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const CATS = [
  ["order_issue", "Problem with an order"],
  ["refund", "Refund or return"],
  ["delivery", "Delivery"],
  ["payment", "Payment"],
  ["other", "Something else"],
];

export function NewTicket() {
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const orders = useLoad(() => api("/api/orders"));
  const [f, setF] = useState({
    category: qs.get("order") ? "refund" : "order_issue",
    subject: "",
    description: "",
    order_id: qs.get("order") ?? "",
  });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<Record<string, string>>({});
  const fe = (k: string) =>
    local[k] ?? err?.details?.find((d) => d.field === k)?.message;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.subject.trim().length < 3)
      v.subject = "Add a short subject (at least 3 characters).";
    if (f.description.trim().length < 10)
      v.description = "Tell us a bit more (at least 10 characters).";
    setLocal(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setErr(null);
    try {
      const d = await api("/api/tickets", {
        method: "POST",
        body: { ...f, order_id: f.order_id ? Number(f.order_id) : null },
      });
      nav(`/tickets/${d.ticket.id}`);
    } catch (x: any) {
      setErr(x);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Open a support ticket
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Share the details below and our support team will respond right away.
        </p>
      </header>

      <form
        className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
        onSubmit={submit}
        noValidate
      >
        {err && !err.details?.length && (
          <div
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {err.message}
          </div>
        )}

        <label className="block text-sm font-semibold text-slate-700">
          What's this about?
          <select
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {CATS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-slate-700">
          Order (optional)
          <select
            value={f.order_id}
            onChange={(e) => setF({ ...f, order_id: e.target.value })}
            disabled={orders.loading}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            <option value="">No specific order</option>
            {(orders.data ?? []).map((o: any) => (
              <option key={o.id} value={o.id}>
                {o.order_number} · {o.items.join(", ")}
              </option>
            ))}
          </select>
          {orders.error && (
            <em className="mt-1 block text-xs font-normal not-italic text-red-600">
              Couldn't load your orders. You can still continue without one.
            </em>
          )}
        </label>

        <label className="block text-sm font-semibold text-slate-700">
          Subject
          <input
            value={f.subject}
            maxLength={200}
            onChange={(e) => setF({ ...f, subject: e.target.value })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          {fe("subject") && (
            <em className="mt-1 block text-xs font-medium not-italic text-red-600">
              {fe("subject")}
            </em>
          )}
        </label>

        <label className="block text-sm font-semibold text-slate-700">
          Describe the issue
          <textarea
            rows={5}
            value={f.description}
            maxLength={4000}
            onChange={(e) => setF({ ...f, description: e.target.value })}
            placeholder="e.g. The earbuds stopped charging. I'd like a refund."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          {fe("description") && (
            <em className="mt-1 block text-xs font-medium not-italic text-red-600">
              {fe("description")}
            </em>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-50"
            disabled={busy}
          >
            {busy ? "Submitting…" : "Submit ticket"}
          </button>
          <Link
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            to="/tickets"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
