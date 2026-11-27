import { Router } from "express";
import { z } from "zod";
import { getPool } from "../db.js";
import { asyncHandler, requireAuth, requireCustomer } from "../helpers.js";
import {
  getOrderForUser,
  listOrdersForCustomer,
  requestRefund,
} from "../services/ordersRefunds.js";

const router = Router();

const refundInSchema = z.object({
  order_id: z.number().int().positive(),
  amount: z.number().positive().max(10_000_000).nullable().optional(),
  reason: z.string().trim().min(3).max(500),
  ticket_id: z.number().int().positive().nullable().optional(),
});

router.get(
  "/orders",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const orders = await listOrdersForCustomer(getPool(), req.user.id);
    return res.json(orders);
  })
);

router.get(
  "/orders/:orderId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const order = await getOrderForUser(
      getPool(),
      req.user,
      req.params.orderId
    );
    return res.json(order);
  })
);

router.get(
  "/refunds",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const resDb = await getPool().query(
      "SELECT * FROM refunds WHERE requested_by = $1 ORDER BY id DESC",
      [req.user.id]
    );
    return res.json(
      resDb.rows.map((r) => ({ ...r, amount: Number(r.amount) }))
    );
  })
);

router.post(
  "/refunds",
  requireAuth,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const body = refundInSchema.parse(req.body);
    const idempotencyKey = req.header("Idempotency-Key") || null;
    const result = await requestRefund(req.user, {
      orderRef: body.order_id,
      amount: body.amount ?? null,
      reason: body.reason,
      ticketId: body.ticket_id ?? null,
      idempotencyKey,
    });
    return res.status(201).json({
      refund: result.refund,
      outcome: result.outcome,
    });
  })
);

export default router;
