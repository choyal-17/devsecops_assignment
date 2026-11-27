import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { getPool } from "./db.js";
import { errorMiddleware } from "./helpers.js";
import authRoutes from "./routes/auth.js";
import chatbotRoutes from "./routes/chatbot.js";
import ordersRoutes from "./routes/orders.js";
import staffRoutes from "./routes/staff.js";
import ticketsRoutes from "./routes/tickets.js";
import { getChatbotStatus } from "./services/chatbot.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, "../../frontend/dist");

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes(origin)),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => {
    try {
      await getPool().query("SELECT 1");
      return res.json({ status: "ok", database: "postgresql", chatbot: getChatbotStatus() });
    } catch {
      return res.status(503).json({ status: "degraded", database: "unreachable" });
    }
  });

  app.use("/api/auth", authRoutes);
  app.use("/api", ordersRoutes);
  app.use("/api/tickets", ticketsRoutes);
  app.use("/api/staff", staffRoutes);
  app.use("/api/chatbot", chatbotRoutes);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: { code: "not_found", message: "Endpoint not found.", details: null } });
  });

  // Serve built React frontend in production / Docker
  if (fs.existsSync(path.join(FRONTEND_DIST, "index.html"))) {
    app.use(express.static(FRONTEND_DIST));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(FRONTEND_DIST, "index.html"));
    });
  } else {
    app.use((_req, res) => {
      res.status(404).json({ error: { code: "not_found", message: "Endpoint not found.", details: null } });
    });
  }

  app.use(errorMiddleware);
  return app;
}
