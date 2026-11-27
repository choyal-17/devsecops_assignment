import { Router } from "express";
import { z } from "zod";
import { asyncHandler, requireAuth } from "../helpers.js";
import {
  createChatSession,
  deleteChatSession,
  getChatbotStatus,
  getChatSessionDetail,
  listChatSessions,
  sendChatMessage,
} from "../services/chatbot.js";
import { getAllPolicySections } from "../services/policy.js";

const router = Router();

const sessionCreateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
});

const chatMessageSchema = z.object({
  content: z.string().trim().min(1, "Message can't be empty").max(2000),
});

router.get(
  "/status",
  requireAuth,
  asyncHandler(async (_req, res) => {
    return res.json(getChatbotStatus());
  })
);

router.get(
  "/policy",
  requireAuth,
  asyncHandler(async (_req, res) => {
    return res.json({ sections: getAllPolicySections() });
  })
);

router.get(
  "/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessions = await listChatSessions(req.user.id);
    return res.json(sessions);
  })
);

router.post(
  "/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = sessionCreateSchema.parse(req.body || {});
    const created = await createChatSession(req.user, body.title);
    return res.status(201).json(created);
  })
);

router.get(
  "/sessions/:sessionId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const detail = await getChatSessionDetail(
      req.user.id,
      Number(req.params.sessionId)
    );
    return res.json(detail);
  })
);

router.delete(
  "/sessions/:sessionId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await deleteChatSession(
      req.user.id,
      Number(req.params.sessionId)
    );
    return res.json(result);
  })
);

router.post(
  "/sessions/:sessionId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = chatMessageSchema.parse(req.body);
    const result = await sendChatMessage(
      req.user,
      Number(req.params.sessionId),
      body.content
    );
    return res.status(201).json(result);
  })
);

export default router;
