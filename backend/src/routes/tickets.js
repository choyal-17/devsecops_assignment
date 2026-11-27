import { Router } from "express";
import { z } from "zod";
import { getPool } from "../db.js";
import {
  AppError,
  asyncHandler,
  notFound,
  recordAudit,
  requireAuth,
  requireCustomer,
  STAFF_ROLES,
} from "../helpers.js";
import { handleCustomerMessage } from "../services/agent.js";
import { toDateOnly } from "../services/ordersRefunds.js";

const router = Router();

const URGENT_WORDS = [
  "urgent",
  "immediately",
  "fraud",
  "charged twice",
  "stolen",
  "asap",
];

const ticketCreateSchema = z.object({
  category: z.enum(["order_issue", "refund", "delivery", "payment", "other"]),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters")
    .max(200),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(4000),
  order_id: z.number().int().positive().nullable().optional(),
});

const messageInSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message can't be empty")
    .max(2000),
});

export async function getTicketForUser(user, ticketId) {
  const id = Number(ticketId);
  if (!Number.isInteger(id) || id <= 0) {
    throw notFound("Ticket not found.");
  }
  const res = await getPool().query("SELECT * FROM tickets WHERE id = $1", [id]);
  const ticket = res.rows[0];
  if (!ticket || (!STAFF_ROLES.has(user.role) && ticket.customer_id !== user.id)) {
    throw notFound("Ticket not found.");
  }
  return ticket;
}

export async function buildTicketDetail(ticket) {
  const pool = getPool();
  const [orderRes, msgRes, refRes, escRes] = await Promise.all([
    ticket.order_id
      ? pool.query("SELECT * FROM orders WHERE id = $1", [ticket.order_id])
      : Promise.resolve({ rows: [] }),
    pool.query(
      "SELECT * FROM messages WHERE ticket_id = $1 ORDER BY id ASC",
      [ticket.id]
    ),
    pool.query("SELECT * FROM refunds WHERE ticket_id = $1 ORDER BY id ASC", [
      ticket.id,
    ]),
    pool.query(
      "SELECT * FROM escalations WHERE ticket_id = $1 ORDER BY id ASC",
      [ticket.id]
    ),
  ]);

  let order = orderRes.rows[0] || null;
  if (order) {
    const ordRefunds = await pool.query(
      "SELECT * FROM refunds WHERE order_id = $1 ORDER BY id ASC",
      [order.id]
    );
    order = {
      ...order,
      delivery_date: toDateOnly(order.delivery_date),
      total_amount: Number(order.total_amount),
      refunds: ordRefunds.rows.map((r) => ({ ...r, amount: Number(r.amount) })),
    };
  }

  return {
    ticket,
    order,
    messages: msgRes.rows,
    refunds: refRes.rows.map((r) => ({ ...r, amount: Number(r.amount) })),
    escalations: escRes.rows,
  };
}

export async function reopenIfNeeded(ticket) {
  const pool = getPool();
  if (ticket.status === "waiting_customer") {
    await pool.query(
      "UPDATE tickets SET status = 'escalated', updated_at = NOW() WHERE id = $1",
      [ticket.id]
    );
    ticket.status = "escalated";
  } else if (ticket.status === "resolved" || ticket.status === "closed") {
    await pool.query(
      "UPDATE tickets SET status = 'in_progress', updated_at = NOW() WHERE id = $1",
      [ticket.id]
    );
    ticket.status = "in_progress";
  }
}

router.post(
  "/",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const body = ticketCreateSchema.parse(req.body);
    const pool = getPool();

    if (body.order_id !== null && body.order_id !== undefined) {
      const oRes = await pool.query("SELECT * FROM orders WHERE id = $1", [
        body.order_id,
      ]);
      const order = oRes.rows[0];
      if (!order || order.customer_id !== req.user.id) {
        throw notFound("Order not found.");
      }
    }

    const cleanSubject = body.subject.includes("\n")
      ? body.subject.trim()
      : body.subject.replace(/\s+/g, " ").trim();

    const lower = `${cleanSubject} ${body.description}`.toLowerCase();
    const priority = URGENT_WORDS.some((w) => lower.includes(w))
      ? "high"
      : body.category === "other"
      ? "low"
      : "medium";

    const tRes = await pool.query(
      `INSERT INTO tickets (customer_id, order_id, subject, description, category, priority)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        req.user.id,
        body.order_id ?? null,
        cleanSubject,
        body.description,
        body.category,
        priority,
      ]
    );
    const ticket = tRes.rows[0];

    await pool.query(
      `INSERT INTO messages (ticket_id, sender_type, content)
       VALUES ($1, 'customer', $2)`,
      [ticket.id, body.description]
    );
    await recordAudit(pool, "ticket.created", "ticket", ticket.id, req.user.id);

    await handleCustomerMessage(req.user, ticket, body.description);

    const refreshed = await pool.query("SELECT * FROM tickets WHERE id = $1", [
      ticket.id,
    ]);
    const detail = await buildTicketDetail(refreshed.rows[0]);
    return res.status(201).json(detail);
  })
);

router.get(
  "/",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const pool = getPool();
    const params = [req.user.id];
    let sql = "SELECT * FROM tickets WHERE customer_id = $1";
    if (status) {
      params.push(status);
      sql += " AND status = $2";
    }
    sql += " ORDER BY updated_at DESC, id DESC";
    const rows = (await pool.query(sql, params)).rows;
    return res.json(rows);
  })
);

router.get(
  "/:ticketId",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const detail = await buildTicketDetail(ticket);
    return res.json(detail);
  })
);

router.get(
  "/:ticketId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const msgs = await getPool().query(
      "SELECT * FROM messages WHERE ticket_id = $1 ORDER BY id ASC",
      [ticket.id]
    );
    return res.json(msgs.rows);
  })
);

router.post(
  "/:ticketId/messages",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const body = messageInSchema.parse(req.body);
    const ticket = await getTicketForUser(req.user, req.params.ticketId);

    if (ticket.status === "closed") {
      throw new AppError(
        409,
        "ticket_closed",
        "This ticket is closed. Please open a new ticket."
      );
    }

    await reopenIfNeeded(ticket);

    const pool = getPool();
    const mineRes = await pool.query(
      `INSERT INTO messages (ticket_id, sender_type, content)
       VALUES ($1, 'customer', $2)
       RETURNING *`,
      [ticket.id, body.content]
    );
    const mine = mineRes.rows[0];

    const replies = await handleCustomerMessage(req.user, ticket, body.content);
    const refreshed = await pool.query("SELECT * FROM tickets WHERE id = $1", [
      ticket.id,
    ]);

    return res.status(201).json({
      messages: [mine, ...replies],
      ticket: refreshed.rows[0],
    });
  })
);

export default router;
