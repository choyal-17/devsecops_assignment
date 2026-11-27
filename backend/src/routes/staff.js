import { Router } from "express";
import { z } from "zod";
import { getPool } from "../db.js";
import { asyncHandler, recordAudit, requireAuth, requireStaff } from "../helpers.js";
import { decideEscalation, listEscalations } from "../services/ordersRefunds.js";
import { buildTicketDetail, getTicketForUser } from "./tickets.js";

const router = Router();
router.use(requireAuth, requireStaff);

const ticketUpdateSchema = z.object({
  status: z
    .enum([
      "open",
      "in_progress",
      "waiting_customer",
      "escalated",
      "resolved",
      "closed",
    ])
    .nullable()
    .optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).nullable().optional(),
});

const noteInSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

const messageInSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

const decisionInSchema = z.object({
  decision: z.enum(["approve", "reject", "more_info"]),
  note: z.string().max(1000).nullable().optional(),
});

router.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    const pool = getPool();
    const statusRes = await pool.query(
      "SELECT status, COUNT(*)::int AS count FROM tickets GROUP BY status"
    );
    const by_status = {};
    let total = 0;
    for (const row of statusRes.rows) {
      by_status[row.status] = Number(row.count);
      total += Number(row.count);
    }

    const escRes = await pool.query(
      "SELECT COUNT(*)::int AS count FROM escalations WHERE decision IN ('pending', 'more_info')"
    );
    const pending_escalations = Number(escRes.rows[0]?.count || 0);
    return res.json({ by_status, pending_escalations, total });
  })
);

router.get(
  "/tickets",
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const { q, status, priority, category } = req.query;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const offset = Math.max(0, Number(req.query.offset || 0));

    const where = [];
    const params = [];

    if (q && String(q).trim()) {
      const trimmed = String(q).trim();
      const like = `%${trimmed}%`;
      params.push(like);
      const idx = params.length;
      const numericPart = trimmed.replace(/^#/, "");
      if (/^\d+$/.test(numericPart)) {
        params.push(Number(numericPart));
        where.push(
          `(t.subject ILIKE $${idx} OR t.description ILIKE $${idx} OR u.email ILIKE $${idx} OR u.name ILIKE $${idx} OR t.id = $${params.length})`
        );
      } else {
        where.push(
          `(t.subject ILIKE $${idx} OR t.description ILIKE $${idx} OR u.email ILIKE $${idx} OR u.name ILIKE $${idx})`
        );
      }
    }

    if (status) {
      params.push(String(status));
      where.push(`t.status = $${params.length}`);
    }
    if (priority) {
      params.push(String(priority));
      where.push(`t.priority = $${params.length}`);
    }
    if (category) {
      params.push(String(category));
      where.push(`t.category = $${params.length}`);
    }

    params.push(limit, offset);
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const sql = `
      SELECT t.*,
             u.name AS customer_name,
             u.email AS customer_email,
             o.order_number AS order_number
      FROM tickets t
      JOIN users u ON u.id = t.customer_id
      LEFT JOIN orders o ON o.id = t.order_id
      ${whereSql}
      ORDER BY t.updated_at DESC, t.id DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const rows = (await pool.query(sql, params)).rows;
    return res.json(rows);
  })
);

router.get(
  "/tickets/:ticketId",
  asyncHandler(async (req, res) => {
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const pool = getPool();
    const detail = await buildTicketDetail(ticket);
    const [custRes, notesRes] = await Promise.all([
      pool.query(
        "SELECT id, name, email, role FROM users WHERE id = $1",
        [ticket.customer_id]
      ),
      pool.query(
        "SELECT id, author_id, content, created_at FROM ticket_notes WHERE ticket_id = $1 ORDER BY id ASC",
        [ticket.id]
      ),
    ]);

    return res.json({
      ...detail,
      customer: custRes.rows[0],
      notes: notesRes.rows,
    });
  })
);

router.patch(
  "/tickets/:ticketId",
  asyncHandler(async (req, res) => {
    const body = ticketUpdateSchema.parse(req.body);
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const pool = getPool();

    const nextStatus = body.status ?? ticket.status;
    const nextPriority = body.priority ?? ticket.priority;

    await pool.query(
      "UPDATE tickets SET status = $1, priority = $2, updated_at = NOW() WHERE id = $3",
      [nextStatus, nextPriority, ticket.id]
    );
    await recordAudit(pool, "ticket.updated", "ticket", ticket.id, req.user.id, {
      status: body.status ?? null,
      priority: body.priority ?? null,
    });

    return res.json({
      id: ticket.id,
      status: nextStatus,
      priority: nextPriority,
    });
  })
);

router.post(
  "/tickets/:ticketId/notes",
  asyncHandler(async (req, res) => {
    const body = noteInSchema.parse(req.body);
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const pool = getPool();

    const noteRes = await pool.query(
      `INSERT INTO ticket_notes (ticket_id, author_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, author_id, content, created_at`,
      [ticket.id, req.user.id, body.content]
    );
    await recordAudit(
      pool,
      "ticket.note_added",
      "ticket",
      ticket.id,
      req.user.id
    );
    return res.status(201).json(noteRes.rows[0]);
  })
);

router.post(
  "/tickets/:ticketId/messages",
  asyncHandler(async (req, res) => {
    const body = messageInSchema.parse(req.body);
    const ticket = await getTicketForUser(req.user, req.params.ticketId);
    const pool = getPool();

    const msgRes = await pool.query(
      `INSERT INTO messages (ticket_id, sender_type, content)
       VALUES ($1, 'staff', $2)
       RETURNING *`,
      [ticket.id, body.content]
    );
    if (ticket.status === "open") {
      await pool.query(
        "UPDATE tickets SET status = 'in_progress', updated_at = NOW() WHERE id = $1",
        [ticket.id]
      );
    } else {
      await pool.query("UPDATE tickets SET updated_at = NOW() WHERE id = $1", [
        ticket.id,
      ]);
    }

    return res.status(201).json(msgRes.rows[0]);
  })
);

router.get(
  "/escalations",
  asyncHandler(async (req, res) => {
    const decision = req.query.decision ? String(req.query.decision) : null;
    const rows = await listEscalations(decision);
    return res.json(rows);
  })
);

router.post(
  "/escalations/:escId/decision",
  asyncHandler(async (req, res) => {
    const body = decisionInSchema.parse(req.body);
    const escId = Number(req.params.escId);
    const updated = await decideEscalation(
      req.user,
      escId,
      body.decision,
      body.note ?? null
    );
    return res.json(updated);
  })
);

export default router;
