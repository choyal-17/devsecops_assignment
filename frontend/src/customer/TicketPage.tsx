import { FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUp } from "lucide-react";
import { api, ApiError } from "../shared/api";
import Thread from "../shared/Thread";
import {
  Badge,
  ErrorBox,
  RefundTrack,
  Spinner,
  fdate,
  money,
  useLoad,
} from "../shared/ui";

export default function TicketPage() {
  const { id } = useParams();
  const { data, error, loading, reload } = useLoad(
    () => api(`/api/tickets/${id}`),
    [id],
    8000
  );
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendErr, setSendErr] = useState<ApiError | null>(null);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const { ticket: t, order, messages, refunds, escalations } = data;
  const closed = t.status === "closed";

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setSendErr(null);
    try {
      await api(`/api/tickets/${id}/messages`, {
        method: "POST",
        body: { content: text },
      });
      setText("");
      await reload();
    } catch (x: any) {
      setSendErr(x);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/tickets"
            className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Tickets
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.subject}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            #{t.id} · opened {fdate(t.created_at)}
          </p>
        </div>
        <Badge value={t.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <section className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <Thread messages={messages} pending={busy} />
          {sendErr && (
            <div
              className="mx-5 mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              role="alert"
            >
              <span>
                {sendErr.message} Your message wasn't sent, so nothing was
                changed.
              </span>
              <button
                className="font-semibold underline"
                onClick={() => setSendErr(null)}
              >
                Dismiss
              </button>
            </div>
          )}
          <div className="border-t border-slate-200 bg-white p-4">
            <form
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-2xs focus-within:border-teal-500"
              onSubmit={send}
            >
              <input
                value={text}
                disabled={closed}
                maxLength={2000}
                placeholder={
                  closed ? "This ticket is closed." : "Write a message..."
                }
                aria-label="Message"
                onChange={(e) => setText(e.target.value)}
                className="flex-1 bg-transparent py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
              />
              <button
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
                disabled={busy || closed || !text.trim()}
                aria-label="Send"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">Order</h2>
            {order ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/orders/${order.id}`}
                    className="font-bold text-teal-700 hover:underline"
                  >
                    {order.order_number}
                  </Link>
                  <Badge value={order.status} />
                </div>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-slate-500">Items</dt>
                  <dd className="text-slate-900">{order.items.join(", ")}</dd>
                  <dt className="text-slate-500">Total</dt>
                  <dd className="font-semibold text-slate-900">
                    {money(order.total_amount)}
                  </dd>
                  <dt className="text-slate-500">
                    {order.status === "delivered" ? "Delivered" : "Expected"}
                  </dt>
                  <dd className="text-slate-900">
                    {fdate(order.delivery_date)}
                  </dd>
                </dl>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                No order linked yet. Share your order ID (e.g. ORD-1001) in the
                chat.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Refund progress
            </h2>
            {refunds.length === 0 ? (
              <p className="text-sm text-slate-500">
                No refund requested on this ticket.
              </p>
            ) : (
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
                    {r.transaction_ref && (
                      <p className="mt-2 text-xs text-slate-500">
                        Reference:{" "}
                        <span className="font-mono">{r.transaction_ref}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {escalations.some((e: any) => e.decision === "pending") && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                A specialist is reviewing this. You'll get a reply here.
              </p>
            )}
            {escalations.some((e: any) => e.decision === "more_info") && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                A specialist asked for more information. Reply in the chat.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
