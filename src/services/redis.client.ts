import Redis from "ioredis";
import { logger } from "../lib/logger";

let redis: Redis | null = null;

if (process.env.REDIS_URL) {
  redis = new Redis(process.env.REDIS_URL, { lazyConnect: true });

  redis.on("connect", () => logger.info("Redis connected"));
  redis.on("error", (err) => logger.error({ err }, "Redis error"));

  redis.connect().catch((err) => {
    logger.warn({ err }, "Redis unavailable — falling back to in-memory sessions");
    redis = null;
  });
}

export { redis };
