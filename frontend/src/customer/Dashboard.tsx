import { Link } from "react-router-dom";
import {
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  RefreshCw,
  Ticket,
} from "lucide-react";
import { api } from "../shared/api";
import { useAuth } from "../shared/auth";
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

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(async () => {
    const [orders, tickets, refunds] = await Promise.all([
      api("/api/orders"),
      api("/api/tickets"),
      api("/api/refunds"),
    ]);
    return { orders, tickets, refunds };
  });

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const { orders, tickets, refunds } = data!;
  const open = tickets.filter(
    (t: any) => !["resolved", "closed"].includes(t.status)
  );
  const deliveredCount = orders.filter(
    (o: any) => o.status === "delivered"
  ).length;
  const pendingRefunds = refunds.filter(
    (r: any) => r.status === "pending_review"
  ).length;

  return (
    <div className="space-y-6">
      {/* Teal-to-Blue Gradient Banner matching Figma */}
      <section className="rounded-2xl bg-gradient-to-r from-[#009688] via-[#00838f] to-[#1565c0] px-6 py-6 text-white shadow-sm">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Welcome back, {user!.name}!
        </h1>
        <p className="mt-1 text-sm text-white/90">
          Here's a snapshot of your orders, support tickets, and refunds.
        </p>
      </section>

      {/* Key Statistics Row matching Figma */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Key Statistics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Orders</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {orders.length}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Package className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Delivered</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {deliveredCount}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-600">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Open Tickets</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {open.length}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Ticket className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Refunds Pending
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {pendingRefunds}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Clock className="h-5 w-5" />
            </span>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Split: Recent Activity + Quick Actions matching Figma */}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Bell className="h-4 w-4 text-slate-500" />
              Recent Orders & Tickets
            </h2>
            <span className="rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
              {orders.length} Orders
            </span>
          </div>

          {orders.length === 0 ? (
            <Empty title="No orders yet" />
          ) : (
            <div className="space-y-2.5">
              {orders.slice(0, 4).map((o: any) => (
                <Link
                  key={o.id}
                  to={`/orders/${o.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50/80 px-4 py-3 transition hover:bg-slate-100/80"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-600 shadow-2xs">
                      <Package className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {o.order_number} · {o.items.join(", ")}
                      </p>
                      <p className="text-xs text-slate-500">
                        {money(o.total_amount)} ·{" "}
                        {o.status === "delivered" ? "Delivered" : "Expected"}{" "}
                        {fdate(o.delivery_date)}
                      </p>
                    </div>
                  </div>
                  <Badge value={o.refunds[0]?.status ?? o.status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Quick Actions Card matching Figma */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Quick Actions
          </h2>
          <div className="space-y-3">
            <Link
              to="/chat"
              className="flex items-center gap-3.5 rounded-xl border border-teal-100 bg-teal-50/60 p-3.5 transition hover:bg-teal-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Open Support Chat
                </p>
                <p className="text-xs text-slate-500">
                  Track orders or request a refund
                </p>
              </div>
            </Link>

            <Link
              to="/tickets/new"
              className="flex items-center gap-3.5 rounded-xl border border-teal-100 bg-teal-50/60 p-3.5 transition hover:bg-teal-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
                <Plus className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Create Support Ticket
                </p>
                <p className="text-xs text-slate-500">
                  Submit a new issue for review
                </p>
              </div>
            </Link>

            <Link
              to="/policy"
              className="flex items-center gap-3.5 rounded-xl border border-teal-100 bg-teal-50/60 p-3.5 transition hover:bg-teal-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
                <BookOpen className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  View Return Policy
                </p>
                <p className="text-xs text-slate-500">
                  Check return windows by category
                </p>
              </div>
            </Link>
          </div>
        </section>
      </div>

      {/* Refund Tracker */}
      {refunds.length > 0 && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <RefreshCw className="h-4 w-4 text-teal-600" />
            Refund Progress
          </h2>
          <ul className="divide-y divide-slate-100">
            {refunds.map((r: any) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {money(r.amount)}
                    </span>
                    <Badge value={r.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Order #{r.order_id} · {fdate(r.created_at)}
                    {r.transaction_ref && ` · Ref ${r.transaction_ref}`}
                  </p>
                </div>
                <div className="w-full sm:w-80">
                  <RefundTrack status={r.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
