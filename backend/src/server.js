import { createApp } from "./app.js";
import { config } from "./config.js";
import { closePool, initDb, seedIfEmpty } from "./db.js";

async function start() {
  await initDb();
  if (config.autoSeed) {
    await seedIfEmpty();
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(
      `SupportMate API listening on http://localhost:${config.port} (Gemini: ${
        config.geminiApiKey ? config.geminiModel : "fallback mode"
      })`
    );
  });

  server.on("error", (err) => {
    if (err?.code === "EADDRINUSE") {
      console.error(
        `\nPort ${config.port} is already in use. Stop the other process (or Docker container) using port ${config.port} and try again.\n`
      );
      process.exit(1);
    }
    throw err;
  });

  const shutdown = async () => {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  if (err?.code === "ECONNREFUSED" || err?.errors?.some?.((e) => e?.code === "ECONNREFUSED")) {
    console.error(
      "\nCould not connect to PostgreSQL (ECONNREFUSED).\n" +
        "Make sure PostgreSQL is installed and running on localhost:5432, or check DATABASE_URL in backend/.env.\n" +
        "On macOS with Homebrew:\n" +
        "  brew install postgresql@16\n" +
        "  brew services start postgresql@16\n"
    );
  } else {
    console.error("Failed to start server:", err);
  }
  process.exit(1);
});
