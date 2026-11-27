import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Headphones,
  Package,
  RefreshCw,
  ShoppingBag,
  Star,
  Tag,
  Ticket,
} from "lucide-react";
import { Badge, RefundTrack, fdate, money } from "../shared/ui";

const MENU_ICONS: Record<string, any> = {
  package: Package,
  refund: RefreshCw,
  shop: ShoppingBag,
  tag: Tag,
  policy: BookOpen,
  human: Headphones,
};

export default function ChatRichCards({
  cardData,
  onPrompt,
  onNavigate,
}: {
  cardData?: any;
  onPrompt?: (text: string) => void;
  onNavigate?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!cardData) return null;

  const { menu, products, promo, orders, order, refund, policy, ticket, ticketId } =
    cardData;

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      {Array.isArray(menu) && menu.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {menu.map((item: any) => {
            const Icon = MENU_ICONS[item.icon] ?? Package;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onPrompt?.(item.prompt)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-700"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {Array.isArray(products) && products.length > 0 && (
        <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1.5">
          {products.map((p: any) => (
            <div
              key={p.id}
              className="flex w-56 shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
            >
              <div>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-700">
                    {p.badge}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {p.rating}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-slate-900">{p.name}</p>
                <p className="text-[11px] font-medium text-slate-400">
                  {p.category}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {p.description}
                </p>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2.5">
                <p className="text-sm font-bold text-slate-900">
                  {money(p.price)}
                </p>
                <div className="mt-2 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onPrompt?.(`What is the return policy for ${p.category}?`)
                    }
                    className="w-full rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal-700"
                  >
                    Check Return Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrompt?.("Do you have any discount codes?")}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Apply Promo Code
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {promo && (
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-teal-50 to-white p-3.5 text-xs shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <Tag className="h-3.5 w-3.5 text-teal-700" />
              {promo.title}
            </span>
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700 ring-1 ring-green-200">
              Active
            </span>
          </div>
          <p className="mt-1.5 text-slate-600">{promo.details}</p>
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-dashed border-teal-300 bg-white px-3 py-2">
            <span className="font-mono text-sm font-bold tracking-wider text-teal-700">
              {promo.code}
            </span>
            <button
              type="button"
              onClick={() => copyCode(promo.code)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white transition ${
                copied ? "bg-green-600" : "bg-teal-600 hover:bg-teal-700"
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Code
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {Array.isArray(orders) && orders.length > 0 && (
        <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1.5">
          {orders.map((o: any) => (
            <div
              key={o.id}
              className="flex w-56 shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/orders/${o.id}`}
                    onClick={onNavigate}
                    className="font-bold text-teal-700 hover:underline"
                  >
                    {o.order_number}
                  </Link>
                  <Badge value={o.status} />
                </div>
                <p className="mt-1.5 font-medium text-slate-800">
                  {o.items.join(", ")}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {money(o.total_amount)} · {o.category}
                </p>
              </div>
              <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => onPrompt?.(`Check status of ${o.order_number}`)}
                  className="w-full rounded-lg border border-slate-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-700 transition hover:bg-slate-200"
                >
                  Track Status
                </button>
                <button
                  type="button"
                  onClick={() => onPrompt?.(`Refund ${o.order_number}`)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Request Refund
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {order && !refund && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <Link
              to={`/orders/${order.id}`}
              onClick={onNavigate}
              className="inline-flex items-center gap-1 font-bold text-teal-700 hover:underline"
            >
              <Package className="h-3.5 w-3.5" />
              {order.order_number}
            </Link>
            <Badge value={order.status} />
          </div>
          <p className="mt-1.5 font-medium text-slate-800">
            {order.items.join(", ")}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
            <span>Total: {money(order.total_amount)}</span>
            <span className="capitalize">Category: {order.category}</span>
            {order.delivery_date && (
              <span>
                {order.status === "delivered" ? "Delivered" : "Expected"}:{" "}
                {fdate(order.delivery_date)}
              </span>
            )}
          </div>
          <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={() => onPrompt?.(`Refund ${order.order_number}`)}
              className="flex-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-700"
            >
              Request Refund
            </button>
            <Link
              to={`/orders/${order.id}`}
              onClick={onNavigate}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              View Details
            </Link>
          </div>
        </div>
      )}

      {refund && (
        <div
          className={`rounded-2xl border p-3.5 text-xs ${
            refund.status === "rejected"
              ? "border-red-200 bg-red-50/70"
              : refund.status === "processed"
              ? "border-green-200 bg-green-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  refund.status === "rejected"
                    ? "text-red-600"
                    : refund.status === "processed"
                    ? "text-green-600"
                    : "text-amber-600"
                }`}
              />
              Refund · {money(refund.amount)}
            </span>
            <Badge value={refund.status} />
          </div>
          <RefundTrack status={refund.status} />
          {refund.transaction_ref && (
            <p className="mt-2 text-[11px] text-slate-600">
              Ref: <span className="font-mono">{refund.transaction_ref}</span>
            </p>
          )}
          {ticketId && (
            <Link
              to={`/tickets/${ticketId}`}
              onClick={onNavigate}
              className="mt-2 inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
            >
              Track Ticket #{ticketId} <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}

      {policy && (
        <div className="rounded-2xl border border-slate-200 bg-teal-50/50 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <BookOpen className="h-3.5 w-3.5 text-teal-700" />
              {policy.category} Return Policy
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-slate-200">
              {policy.window_days} days window
            </span>
          </div>
          <p className="mt-1.5 whitespace-pre-line text-slate-700">
            {policy.category_rules}
          </p>
        </div>
      )}

      {ticket && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <Ticket className="h-3.5 w-3.5 text-amber-600" />
              Ticket #{ticket.id} Created
            </span>
            <Badge value={ticket.status} />
          </div>
          <p className="mt-1 text-slate-700">{ticket.subject}</p>
          <Link
            to={`/tickets/${ticket.id}`}
            onClick={onNavigate}
            className="mt-2 inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
          >
            Open Ticket Thread <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
