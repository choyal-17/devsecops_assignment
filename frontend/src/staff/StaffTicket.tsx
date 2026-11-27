import { FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { api, ApiError } from "../shared/api";
import DecisionPanel from "./DecisionPanel";
import Thread from "../shared/Thread";
import {
  Badge,
  ErrorBox,
  RefundTrack,
  Spinner,
  ftime,
  money,
  useLoad,
} from "../shared/ui";

export default function StaffTicket() {
  const { id } = useParams();
  const { data, error, loading, reload } = useLoad(
    () => api(`/api/staff/tickets/${id}`),
    [id],
    10000
  );
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<ApiError | null>(null);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const { ticket: t, customer, order, refunds, escalations, notes, messages } =
    data;
  const pending = escalations.filter((e: any) =>
    ["pending", "more_info"].includes(e.decision)
  );

  const act = async (fn: () => Promise<any>, done?: () => void) => {
    setErr(null);
    try {
      await fn();
      done?.();
      await reload();
    } catch (x: any) {
      setErr(x);
    }
  };
  const patch = (body: any) =>
    act(() => api(`/api/staff/tickets/${id}`, { method: "PATCH", body }));
  const sendReply = (e: FormEvent) => {
    e.preventDefault();
    if (reply.trim())
      act(
        () =>
          api(`/api/staff/tickets/${id}/messages`, {
            method: "POST",
            body: { content: reply },
          }),
        () => setReply("")
      );
  };
  const addNote = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim())
      act(
        () =>
          api(`/api/staff/tickets/${id}/notes`, {
            method: "POST",
            body: { content: note },
          }),
        () => setNote("")
      );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/staff"
            className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All tickets
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.subject}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            #{t.id} · {customer.name} ({customer.email})
          </p>
        </div>
        <Badge value={t.status} />
      </header>

      {err && (
        <div
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {err.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <h2 className="border-b border-slate-200 px-5 py-3.5 text-base font-bold text-slate-900">
              Conversation
            </h2>
            <Thread messages={messages} staffView />
            <form
              className="flex items-end gap-2.5 border-t border-slate-200 bg-white p-4"
              onSubmit={sendReply}
            >
              <textarea
                rows={2}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Reply to customer…"
                aria-label="Reply"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              <button
                className="h-10 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                disabled={!reply.trim()}
              >
                Send reply
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Internal notes
            </h2>
            {notes.length === 0 ? (
              <p className="text-sm text-slate-500">
                No notes yet. Notes are never shown to the customer.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {notes.map((n: any) => (
                  <li key={n.id} className="py-2.5">
                    <p className="text-slate-800">{n.content}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {ftime(n.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-4 flex items-end gap-2.5" onSubmit={addNote}>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add an internal note…"
                aria-label="Internal note"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              <button
                className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                disabled={!note.trim()}
              >
                Add note
              </button>
            </form>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900">Ticket</h2>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Status
              <select
                value={t.status}
                onChange={(e) => patch({ status: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm font-medium capitalize text-slate-900"
              >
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
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Priority
              <select
                value={t.priority}
                onChange={(e) => patch({ priority: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm font-medium capitalize text-slate-900"
              >
                {["low", "medium", "high", "urgent"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">Order</h2>
            {order ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {order.order_number}
                  </span>
                  <Badge value={order.status} />
                </div>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-slate-500">Items</dt>
                  <dd className="text-slate-900">{order.items.join(", ")}</dd>
                  <dt className="text-slate-500">Total</dt>
                  <dd className="font-semibold text-slate-900">
                    {money(order.total_amount)}
                  </dd>
                  <dt className="text-slate-500">Category</dt>
                  <dd className="capitalize text-slate-900">
                    {order.category}
                  </dd>
                  <dt className="text-slate-500">Delivered</dt>
                  <dd className="text-slate-900">
                    {order.delivery_date ?? "—"}
                  </dd>
                </dl>
              </>
            ) : (
              <p className="text-sm text-slate-500">No order linked.</p>
            )}
          </section>

          {refunds.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                Refunds
              </h2>
              <div className="divide-y divide-slate-100">
                {refunds.map((r: any) => (
                  <div key={r.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {money(r.amount)}
                      </span>
                      <Badge value={r.status} />
                    </div>
                    <RefundTrack status={r.status} />
                    <p className="mt-2 text-xs text-slate-500">{r.reason}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {pending.map((e: any) => (
            <section
              key={e.id}
              className="rounded-2xl border border-slate-200 border-l-4 border-l-teal-600 bg-white p-5 shadow-2xs"
            >
              <h2 className="text-base font-bold text-slate-900">
                Escalation review
              </h2>
              <p className="mt-2 text-sm text-slate-700">{e.summary}</p>
              <div className="mt-2 flex gap-2">
                <Badge value={e.decision} />
                <Badge value={e.priority} />
              </div>
              <DecisionPanel
                escalationId={e.id}
                amount={refunds.find((r: any) => r.id === e.refund_id)?.amount}
                onDone={reload}
              />
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
}
