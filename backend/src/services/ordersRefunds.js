import crypto from "node:crypto";
import { config } from "../config.js";
import { getPool, withTransaction } from "../db.js";
import { AppError, STAFF_ROLES, notFound, recordAudit } from "../helpers.js";
import { returnWindowDays } from "./policy.js";

const ACTIVE_STATUSES = new Set(["pending_review", "processed"]);

export class PaymentError extends Error {
  constructor(message = "Payment processing failed") {
    super(message);
    this.name = "PaymentError";
  }
}

export const paymentGateway = {
  simulateRefundPayment(_orderNumber, amount) {
    if (!(amount > 0)) throw new PaymentError("Invalid amount");
    return `SIM-REF-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  },
};

export function toDateOnly(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

export function normalizeOrderRef(ref) {
  const m = String(ref ?? "").match(/(\d{3,8})/);
  return m ? `ORD-${m[1]}` : null;
}

function formatMoney(amount) {
  return Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export async function getOrderForUser(db, user, ref) {
  const raw = String(ref ?? "").trim();
  let res;

  if (/^\d{1,3}$/.test(raw)) {
    res = await db.query("SELECT * FROM orders WHERE id = $1", [Number(raw)]);
  } else {
    const orderNumber = normalizeOrderRef(raw);
    if (!orderNumber) throw notFound("Order not found.");
    res = await db.query("SELECT * FROM orders WHERE order_number = $1", [orderNumber]);
  }

  const order = res.rows[0];
  if (!order || (!STAFF_ROLES.has(user.role) && order.customer_id !== user.id)) {
    throw notFound("Order not found.");
  }

  const refundsRes = await db.query("SELECT * FROM refunds WHERE order_id = $1 ORDER BY id ASC", [order.id]);
  return {
    ...order,
    delivery_date: toDateOnly(order.delivery_date),
    total_amount: Number(order.total_amount),
    refunds: refundsRes.rows.map((r) => ({ ...r, amount: Number(r.amount) })),
  };
}

export async function listOrdersForCustomer(db, customerId) {
  const ordersRes = await db.query("SELECT * FROM orders WHERE customer_id = $1 ORDER BY id DESC", [customerId]);
  const orders = ordersRes.rows;
  if (orders.length === 0) return [];

  const orderIds = orders.map((o) => o.id);
  const refundsRes = await db.query("SELECT * FROM refunds WHERE order_id = ANY($1::int[]) ORDER BY id ASC", [orderIds]);
  const byOrder = new Map();
  for (const r of refundsRes.rows) {
    const arr = byOrder.get(r.order_id) || [];
    arr.push({ ...r, amount: Number(r.amount) });
    byOrder.set(r.order_id, arr);
  }

  return orders.map((o) => ({
    ...o,
    delivery_date: toDateOnly(o.delivery_date),
    total_amount: Number(o.total_amount),
    refunds: byOrder.get(o.id) || [],
  }));
}

export async function createEscalation(
  db,
  { ticketId = null, summary, priority = "medium", refund = null, actorId = null, customerId = null, order = null }
) {
  let ticket = null;
  if (ticketId) {
    const tRes = await db.query("SELECT * FROM tickets WHERE id = $1", [ticketId]);
    ticket = tRes.rows[0] || null;
  }

  if (!ticket) {
    const subject = order ? `Refund review for ${order.order_number}` : "Escalated request";
    const tInsert = await db.query(
      `INSERT INTO tickets (customer_id, order_id, category, subject, description, status, priority)
       VALUES ($1, $2, 'refund', $3, $4, 'escalated', $5)
       RETURNING *`,
      [customerId, order ? order.id : null, subject, summary, priority]
    );
    ticket = tInsert.rows[0];
    if (refund) {
      await db.query("UPDATE refunds SET ticket_id = $1 WHERE id = $2", [ticket.id, refund.id]);
      refund.ticket_id = ticket.id;
    }
  }

  const refundId = refund ? refund.id : null;
  const existingRes = await db.query(
    `SELECT * FROM escalations
     WHERE ticket_id = $1
       AND decision IN ('pending', 'more_info')
       AND ($2::int IS NULL AND refund_id IS NULL OR refund_id = $2::int)
     LIMIT 1`,
    [ticket.id, refundId]
  );
  if (existingRes.rows[0]) return existingRes.rows[0];

  const escRes = await db.query(
    `INSERT INTO escalations (ticket_id, refund_id, summary, priority)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [ticket.id, refundId, summary.slice(0, 2000), priority]
  );
  const esc = escRes.rows[0];

  const newPriority = priority === "high" || priority === "urgent" ? priority : ticket.priority;
  await db.query("UPDATE tickets SET status = 'escalated', priority = $1, updated_at = NOW() WHERE id = $2", [
    newPriority,
    ticket.id,
  ]);
  await recordAudit(db, "escalation.created", "escalation", esc.id, actorId, {
    ticket_id: ticket.id,
    priority,
  });

  return esc;
}

export async function decideEscalation(staff, escId, decision, note) {
  return withTransaction(async (client) => {
    const escRes = await client.query("SELECT * FROM escalations WHERE id = $1", [escId]);
    const esc = escRes.rows[0];
    if (!esc) throw notFound("Escalation not found.");
    if (esc.decision === "approved" || esc.decision === "rejected") {
      throw new AppError(409, "already_decided", `This escalation was already ${esc.decision}.`);
    }
    if (decision === "more_info" && (!note || !note.trim())) {
      throw new AppError(422, "note_required", "Add a note explaining what information you need from the customer.");
    }

    const ticket = (await client.query("SELECT * FROM tickets WHERE id = $1", [esc.ticket_id])).rows[0];
    let refund = null;
    let refundOrder = null;
    if (esc.refund_id) {
      refund = (await client.query("SELECT * FROM refunds WHERE id = $1", [esc.refund_id])).rows[0] || null;
      if (refund) {
        refundOrder = (await client.query("SELECT * FROM orders WHERE id = $1", [refund.order_id])).rows[0] || null;
      }
    }

    const cleanNote = note?.trim() || null;
    let newDecision;
    let newTicketStatus;
    let msgContent;
    let meta;

    if (decision === "approve") {
      newDecision = "approved";
      if (refund && refund.status === "pending_review") {
        let txn;
        try {
          txn = paymentGateway.simulateRefundPayment(
            refundOrder?.order_number || String(refund.order_id),
            Number(refund.amount)
          );
        } catch {
          throw new AppError(503, "payment_unavailable", "The refund service is unavailable. The refund was NOT approved; try again.");
        }
        await client.query(
          "UPDATE refunds SET status = 'processed', transaction_ref = $1, reviewed_by = $2, updated_at = NOW() WHERE id = $3",
          [txn, staff.id, refund.id]
        );
        await recordAudit(client, "refund.approved", "refund", refund.id, staff.id, { txn });
      }
      newTicketStatus = "resolved";
      msgContent =
        "Good news: a support specialist approved your request" +
        (refund ? ` and your refund of ₹${formatMoney(refund.amount)} is being sent to your original payment method.` : ".");
      meta = { indicator: "refund_approved" };
    } else if (decision === "reject") {
      newDecision = "rejected";
      if (refund && refund.status === "pending_review") {
        await client.query(
          "UPDATE refunds SET status = 'rejected', reviewed_by = $1, decision_note = $2, updated_at = NOW() WHERE id = $3",
          [staff.id, (cleanNote || "").slice(0, 500), refund.id]
        );
        await recordAudit(client, "refund.rejected", "refund", refund.id, staff.id, { note: cleanNote });
      }
      newTicketStatus = "resolved";
      msgContent =
        "A support specialist reviewed your request and couldn't approve it." +
        (cleanNote ? ` Reason: ${cleanNote}` : "");
      meta = { indicator: "refund_rejected" };
    } else if (decision === "more_info") {
      newDecision = "more_info";
      newTicketStatus = "waiting_customer";
      msgContent = `A support specialist needs more information: ${cleanNote}`;
      meta = { indicator: "needs_info" };
    } else {
      throw new AppError(422, "invalid_decision", "Decision must be approve, reject or more_info.");
    }

    const updatedEsc = await client.query(
      `UPDATE escalations
       SET decision = $1, assigned_to = $2, internal_note = COALESCE($3, internal_note), updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [newDecision, staff.id, cleanNote, esc.id]
    );
    await client.query("UPDATE tickets SET status = $1, updated_at = NOW() WHERE id = $2", [newTicketStatus, ticket.id]);
    await client.query(
      "INSERT INTO messages (ticket_id, sender_type, content, meta) VALUES ($1, 'staff', $2, $3::jsonb)",
      [ticket.id, msgContent, JSON.stringify(meta)]
    );
    await recordAudit(client, `escalation.${newDecision}`, "escalation", esc.id, staff.id);

    return updatedEsc.rows[0];
  });
}

export async function listEscalations(decisionFilter = null) {
  const params = [];
  let where = "";
  if (decisionFilter) {
    params.push(decisionFilter);
    where = "WHERE e.decision = $1";
  }

  const res = await getPool().query(
    `SELECT e.*,
            t.subject AS ticket_subject,
            u.name AS customer_name,
            COALESCE(o1.order_number, o2.order_number) AS order_number,
            r.amount AS refund_amount,
            r.status AS refund_status
     FROM escalations e
     JOIN tickets t ON t.id = e.ticket_id
     JOIN users u ON u.id = t.customer_id
     LEFT JOIN orders o1 ON o1.id = t.order_id
     LEFT JOIN refunds r ON r.id = e.refund_id
     LEFT JOIN orders o2 ON o2.id = r.order_id
     ${where}
     ORDER BY e.id DESC`,
    params
  );

  return res.rows.map((row) => ({
    ...row,
    refund_amount: row.refund_amount !== null ? Number(row.refund_amount) : null,
  }));
}

export function validateRefund(order, amount, today = new Date()) {
  if (order.status !== "delivered" || !order.delivery_date) {
    return ["order_not_delivered", `Order ${order.order_number} hasn't been delivered yet, so it isn't eligible for a refund.`];
  }

  const windowDays = returnWindowDays(order.category);
  if (windowDays <= 0) {
    return ["not_returnable", `Items in the ${order.category} category can't be returned under our policy.`];
  }

  const delivery = new Date(`${toDateOnly(order.delivery_date)}T00:00:00Z`);
  const todayUTC = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const days = Math.floor((todayUTC - delivery) / (1000 * 60 * 60 * 24));
  if (days > windowDays) {
    return [
      "return_window_expired",
      `The return window for ${order.order_number} has expired: it was delivered ${days} days ago and ${order.category} items can be returned within ${windowDays} days.`,
    ];
  }

  const active = (order.refunds || []).find((r) => ACTIVE_STATUSES.has(r.status));
  if (active) {
    return ["refund_already_exists", `A refund for ${order.order_number} already exists (status: ${active.status.replace("_", " ")}).`];
  }

  if (amount <= 0 || amount > Number(order.total_amount)) {
    return ["invalid_amount", `The refund amount must be between ₹1 and the order total of ₹${formatMoney(order.total_amount)}.`];
  }

  return null;
}

export async function requestRefund(
  user,
  { orderRef, amount = null, reason, ticketId = null, idempotencyKey = null }
) {
  const pool = getPool();
  const order = await getOrderForUser(pool, user, orderRef);
  if (order.customer_id !== user.id) {
    throw new AppError(403, "forbidden", "Only the customer can request a refund.");
  }

  const finalAmount = Math.round(Number(amount !== null && amount !== undefined ? amount : order.total_amount) * 100) / 100;
  const key = String(idempotencyKey || `order:${order.id}`).slice(0, 120);

  const existing = (await pool.query("SELECT * FROM refunds WHERE idempotency_key = $1", [key])).rows[0];
  if (existing) {
    if (existing.order_id !== order.id || existing.requested_by !== user.id) {
      throw new AppError(409, "idempotency_conflict", "This idempotency key was used for a different request.");
    }
    return { refund: { ...existing, amount: Number(existing.amount) }, outcome: "duplicate", escalation: null };
  }

  if (ticketId !== null && ticketId !== undefined) {
    const t = (await pool.query("SELECT * FROM tickets WHERE id = $1", [ticketId])).rows[0];
    if (!t || t.customer_id !== user.id) throw new AppError(404, "not_found", "Ticket not found.");
  }

  const problem = validateRefund(order, finalAmount);
  if (problem) {
    const [code, message] = problem;
    await recordAudit(pool, "refund.rejected_by_policy", "order", order.id, user.id, { code });
    throw new AppError(code === "refund_already_exists" ? 409 : 422, code, message);
  }

  return withTransaction(async (client) => {
    let refund;
    try {
      refund = (
        await client.query(
          `INSERT INTO refunds (order_id, ticket_id, amount, reason, status, requested_by, idempotency_key)
           VALUES ($1, $2, $3, $4, 'pending_review', $5, $6)
           RETURNING *`,
          [order.id, ticketId, finalAmount, String(reason).slice(0, 500), user.id, key]
        )
      ).rows[0];
    } catch (err) {
      if (err?.code === "23505") {
        const dup = (await pool.query("SELECT * FROM refunds WHERE idempotency_key = $1", [key])).rows[0];
        if (dup) return { refund: { ...dup, amount: Number(dup.amount) }, outcome: "duplicate", escalation: null };
      }
      throw err;
    }

    await recordAudit(client, "refund.requested", "refund", refund.id, user.id, {
      amount: finalAmount,
      order: order.order_number,
    });

    let escalation = null;
    let outcome;

    if (finalAmount > config.refundEscalationThreshold) {
      escalation = await createEscalation(client, {
        ticketId,
        summary: `Refund of ₹${formatMoney(finalAmount)} for ${order.order_number} exceeds the ₹${config.refundEscalationThreshold.toLocaleString("en-IN")} auto-approval limit. Reason: ${String(reason).slice(0, 200)}`,
        priority: "high",
        refund,
        actorId: user.id,
        customerId: user.id,
        order,
      });
      outcome = "escalated";
    } else {
      let txn;
      try {
        txn = paymentGateway.simulateRefundPayment(order.order_number, finalAmount);
      } catch (err) {
        if (err instanceof PaymentError) {
          throw new AppError(503, "payment_unavailable", "The refund service is unavailable. No refund was created; please try again shortly.");
        }
        throw err;
      }

      refund = (
        await client.query(
          "UPDATE refunds SET transaction_ref = $1, status = 'processed', updated_at = NOW() WHERE id = $2 RETURNING *",
          [txn, refund.id]
        )
      ).rows[0];
      await recordAudit(client, "refund.processed", "refund", refund.id, user.id, { auto: true, txn });
      outcome = "processed";
    }

    return { refund: { ...refund, amount: Number(refund.amount) }, outcome, escalation };
  });
}
