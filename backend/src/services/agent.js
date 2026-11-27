import { getPool } from "../db.js";
import { AppError, recordAudit } from "../helpers.js";
import { classifyMessage, extractOrderRef } from "./gemini.js";
import {
  createEscalation,
  getOrderForUser,
  requestRefund,
  toDateOnly,
} from "./ordersRefunds.js";
import { searchReturnPolicy } from "./policy.js";

const INJECTION_NOTICE =
  "I can't change policies, skip checks or ignore my guidelines, but I'm happy to help within them. ";

function formatDateReadable(dateStr) {
  const normalized = toDateOnly(dateStr);
  if (!normalized) return "";
  const d = new Date(`${normalized}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatMoney(val) {
  return Number(val).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function makeReply(content, intent, indicator = null, extra = {}) {
  return {
    content,
    meta: { intent, indicator, ...extra },
  };
}

async function runAgent(user, ticket, text, history) {
  const pool = getPool();
  const analysis = await classifyMessage(text, history);

  let prefix = "";
  if (analysis.injection) {
    await recordAudit(
      pool,
      "agent.prompt_injection_detected",
      "ticket",
      ticket.id,
      user.id
    );
    prefix = INJECTION_NOTICE;
  }

  let ref = analysis.orderRef;
  if (!ref) {
    for (
      let i = history.length - 1;
      i >= Math.max(0, history.length - 8);
      i--
    ) {
      const candidate = extractOrderRef(history[i]);
      if (candidate) {
        ref = candidate;
        break;
      }
    }
    if (!ref && ticket.order_id) {
      const ordRes = await pool.query(
        "SELECT order_number FROM orders WHERE id = $1",
        [ticket.order_id]
      );
      ref = ordRes.rows[0]?.order_number || null;
    }
  }

  if (analysis.intent === "refund" || analysis.intent === "order_status") {
    if (!ref) {
      const what =
        analysis.intent === "refund" ? "refund" : "order status";
      return [
        makeReply(
          `${prefix}I can help with your ${what}. Which order is this about? Please share the order ID (for example ORD-1001).`,
          analysis.intent,
          "needs_order_id"
        ),
      ];
    }

    let order;
    try {
      order = await getOrderForUser(pool, user, ref);
    } catch (err) {
      if (err instanceof AppError && err.status === 404) {
        return [
          makeReply(
            `${prefix}I couldn't find an order ${ref} on your account. Please double-check the ID and try again.`,
            analysis.intent,
            "order_not_found"
          ),
        ];
      }
      throw err;
    }

    if (ticket.order_id === null || ticket.order_id === undefined) {
      await pool.query("UPDATE tickets SET order_id = $1 WHERE id = $2", [
        order.id,
        ticket.id,
      ]);
      ticket.order_id = order.id;
    }

    if (analysis.intent === "order_status") {
      const activeRefund = (order.refunds || []).find(
        (r) => r.status !== "rejected"
      );
      const dateDetail =
        order.delivery_date && order.status === "delivered"
          ? `delivered on ${formatDateReadable(order.delivery_date)}`
          : order.delivery_date
          ? `expected on ${formatDateReadable(order.delivery_date)}`
          : "being prepared";
      const extra = activeRefund
        ? ` Refund status: ${activeRefund.status.replace("_", " ")}.`
        : "";
      return [
        makeReply(
          `${prefix}Order ${order.order_number} is ${order.status} (${dateDetail}). Total ₹${formatMoney(
            order.total_amount
          )}.${extra}`,
          "order_status",
          "order_status"
        ),
      ];
    }

    const pol = searchReturnPolicy(order.category);
    let result;
    try {
      result = await requestRefund(user, {
        orderRef: order.id,
        amount: analysis.amount,
        reason: analysis.reason || "Customer requested refund via chat",
        ticketId: ticket.id,
      });
    } catch (err) {
      if (err instanceof AppError && err.status < 500) {
        await recordAudit(pool, "agent.refund_blocked", "ticket", ticket.id, user.id, {
          code: err.code,
        });
        if (ticket.status === "open") {
          await pool.query(
            "UPDATE tickets SET status = 'in_progress', updated_at = NOW() WHERE id = $1",
            [ticket.id]
          );
          ticket.status = "in_progress";
        }
        const tail =
          err.code === "return_window_expired" || err.code === "not_returnable"
            ? ` Policy: ${pol.category} items — return window ${pol.window_days} days.`
            : "";
        return [
          makeReply(
            `${prefix}${err.message}${tail} If you'd like, I can pass this to a human specialist.`,
            "refund",
            err.status === 422 ? "refund_rejected" : "refund_exists",
            { code: err.code }
          ),
        ];
      }
      throw err;
    }

    const r = result.refund;
    if (result.outcome === "processed") {
      await pool.query(
        "UPDATE tickets SET status = 'resolved', updated_at = NOW() WHERE id = $1",
        [ticket.id]
      );
      ticket.status = "resolved";
      return [
        makeReply(
          `${prefix}Done. Your refund of ₹${formatMoney(r.amount)} for ${
            order.order_number
          } has been processed (ref ${
            r.transaction_ref
          }). It reaches your original payment method in 5-7 business days.`,
          "refund",
          "refund_processed",
          { refund_id: r.id }
        ),
      ];
    }

    if (result.outcome === "escalated") {
      return [
        makeReply(
          `${prefix}Your refund of ₹${formatMoney(
            r.amount
          )} is above our ₹5,000 automatic limit, so I've sent it to a support specialist for review. Nothing has been refunded yet; you can track it on this ticket.`,
          "refund",
          "escalated",
          { refund_id: r.id }
        ),
      ];
    }

    return [
      makeReply(
        `${prefix}A refund request for ${
          order.order_number
        } already exists (status: ${r.status.replace(
          "_",
          " "
        )}). I haven't created a second one.`,
        "refund",
        "refund_exists",
        { refund_id: r.id }
      ),
    ];
  }

  if (analysis.intent === "policy") {
    const pol = searchReturnPolicy(analysis.categoryHint || "");
    return [
      makeReply(
        `${prefix}${pol.category} policy: ${pol.category_rules}\n\nGeneral rules:\n${pol.general_rules}`,
        "policy",
        "policy"
      ),
    ];
  }

  if (analysis.intent === "human") {
    await createEscalation(pool, {
      ticketId: ticket.id,
      summary: `Customer asked for a human. Latest message: ${text.slice(
        0,
        300
      )}`,
      priority: "medium",
      actorId: user.id,
      customerId: user.id,
    });
    return [
      makeReply(
        `${prefix}I've escalated this ticket to a human specialist. They'll reply here as soon as possible.`,
        "human",
        "escalated"
      ),
    ];
  }

  return [
    makeReply(
      `${prefix}Hi! I can check an order's status, explain the return policy, or request a refund. What do you need help with?`,
      "other"
    ),
  ];
}

export async function handleCustomerMessage(user, ticket, text) {
  const pool = getPool();
  const histRes = await pool.query(
    `SELECT content FROM messages
     WHERE ticket_id = $1 AND sender_type = 'customer'
     ORDER BY id ASC`,
    [ticket.id]
  );
  const allCustomer = histRes.rows.map((r) => r.content);
  const history = allCustomer.slice(0, -1);

  let replies;
  try {
    replies = await runAgent(user, ticket, text, history);
  } catch (err) {
    console.error("[agent_failure]", ticket.id, err?.message || err);
    replies = [
      makeReply(
        "I ran into a technical problem and couldn't complete that. I have not changed anything on your order or refund. Please try again in a moment, or ask for a human specialist.",
        "error",
        "error"
      ),
    ];
    try {
      await createEscalation(pool, {
        ticketId: ticket.id,
        summary: `Agent failed (${err?.name || "Error"}) while handling: ${text.slice(
          0,
          200
        )}`,
        priority: "medium",
        actorId: user.id,
        customerId: user.id,
      });
    } catch {
      // ignore escalation error on fail-safe path
    }
  }

  const inserted = [];
  for (const r of replies) {
    const res = await pool.query(
      `INSERT INTO messages (ticket_id, sender_type, content, meta)
       VALUES ($1, 'agent', $2, $3::jsonb)
       RETURNING *`,
      [ticket.id, r.content, JSON.stringify(r.meta)]
    );
    inserted.push(res.rows[0]);
  }
  await pool.query("UPDATE tickets SET updated_at = NOW() WHERE id = $1", [
    ticket.id,
  ]);
  return inserted;
}
