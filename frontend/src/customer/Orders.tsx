import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Bot, Package } from "lucide-react";
import { api } from "../shared/api";
import {
  Badge,
  Empty,
  ErrorBox,
  RefundTrack,
  Spinner,
  fdate,
  money,
  useLoad,
} from "../shared/ui";

export function Orders() {
  const { data, error, loading, reload } = useLoad(() => api("/api/orders"));
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Your orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Select an order to inspect delivery dates, items, or request a
            refund.
          </p>
        </div>
        <Link
          to="/chat"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-700 hover:bg-slate-200"
        >
          <Bot className="h-4 w-4" />
          Ask Support Chat
        </Link>
      </header>

      {data!.length === 0 ? (
        <Empty title="No orders yet" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <ul className="divide-y divide-slate-100">
            {data!.map((o: any) => (
              <li key={o.id}>
                <Link
                  to={`/orders/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-teal-50/40"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                      <Package className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {o.order_number}
                      </p>
                      <p className="truncate text-sm text-slate-500">
                        {o.items.join(", ")} · {o.category}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900">
                      {money(o.total_amount)}
                    </span>
                    <Badge value={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { data: o, error, loading, reload } = useLoad(
    () => api(`/api/orders/${id}`),
    [id]
  );

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/orders"
            className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All orders
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {o.order_number}
          </h1>
          <div className="mt-1.5 flex items-center gap-2 text-sm text-slate-500">
            <Badge value={o.status} />
            {o.delivery_date && (
              <span>
                {o.status === "delivered" ? "Delivered" : "Expected"}{" "}
                {fdate(o.delivery_date)}
              </span>
            )}
          </div>
        </div>
        <Link
          className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
          to={`/tickets/new?order=${o.id}`}
        >
          Get help with this order
        </Link>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900">Items</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm text-slate-700">
            {o.items.map((item: string) => (
              <li key={item} className="py-2.5">
                {item}
              </li>
            ))}
          </ul>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm">
            <dt className="text-slate-500">Category</dt>
            <dd className="font-medium capitalize text-slate-900">
              {o.category}
            </dd>
            <dt className="text-slate-500">Total paid</dt>
            <dd className="font-bold text-slate-900">
              {money(o.total_amount)}
            </dd>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Refund progress
          </h2>
          {o.refunds.length === 0 ? (
            <Empty
              title="No refund requested"
              hint="Eligible orders can be refunded within the category's return window."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {o.refunds.map((r: any) => (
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
                  {r.decision_note && (
                    <p className="mt-1 text-xs text-slate-600">
                      Note: {r.decision_note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
