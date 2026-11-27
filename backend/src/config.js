import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, "../../.env");
const backendEnv = path.resolve(__dirname, "../.env");

if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else if (fs.existsSync(backendEnv)) {
  dotenv.config({ path: backendEnv });
}

const parseOrigins = (raw) =>
  (raw || "http://localhost:5173,http://localhost:3000,http://localhost:8000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

export const config = {
  port: Number(process.env.PORT || 8000),
  nodeEnv: process.env.NODE_ENV || "development",
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://support:change_me_locally@localhost:5432/supportdesk",
  jwtSecret:
    process.env.JWT_SECRET || "dev-only-change-me-use-a-32-byte-secret-key",
  jwtExpireMinutes: Number(process.env.JWT_EXPIRE_MINUTES || 480),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  refundEscalationThreshold: Number(
    process.env.REFUND_ESCALATION_THRESHOLD || 5000
  ),
  geminiApiKey: (process.env.GEMINI_API_KEY || "").trim(),
  geminiModel: (process.env.GEMINI_MODEL || "gemini-3.8-flash").trim(),
  autoSeed: (process.env.AUTO_SEED ?? "true").toLowerCase() !== "false",
};
