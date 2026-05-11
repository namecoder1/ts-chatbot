import { serve } from "@hono/node-server";
import { Hono } from "hono";
import chatRoute from "./api/chat.route";
import { config } from "./config";
import { logger } from "./lib/logger";

const app = new Hono();

// Autenticazione — richiede x-api-key se API_SECRET è impostato in .env
app.use("/chat/*", async (c, next) => {
  if (!config.server.apiSecret) return next();
  if (c.req.header("x-api-key") !== config.server.apiSecret) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return next();
});

// Rate limiter: 20 richieste al minuto per IP
const requestCounts = new Map<string, { count: number; resetAt: number }>();
app.use("*", async (c, next) => {
  const ip = c.req.header("x-forwarded-for") ?? c.req.header("x-real-ip") ?? "local";
  const now = Date.now();
  const entry = requestCounts.get(ip);

  if (!entry || entry.resetAt < now) {
    requestCounts.set(ip, { count: 1, resetAt: now + 60_000 });
  } else if (entry.count >= 20) {
    logger.warn({ ip }, "rate.limit.exceeded");
    return c.json({ error: "Too many requests. Try again in a minute." }, 429);
  } else {
    entry.count++;
  }
  return next();
});

app.route("/chat", chatRoute);
app.get("/health", (c) => c.json({ status: "ok", uptime: process.uptime() }));

const server = serve({ fetch: app.fetch, port: config.server.port }, () => {
  logger.info(`Server running on http://localhost:${config.server.port}`);
});

// Graceful shutdown: aspetta che le richieste in corso finiscano prima di uscire
const shutdown = (signal: string) => {
  logger.info({ signal }, "Shutting down...");
  server.close(() => {
    logger.info("Server closed. Goodbye.");
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
