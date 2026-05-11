import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

export const config = {
  openai: {
    apiKey: process.env.OPENAI_API_KEY ?? "",
    model: "gpt-4o",
  },
  server: {
    port: Number(process.env.PORT) || 3000,
    apiSecret: process.env.API_SECRET ?? "",
  },
  redis: {
    url: process.env.REDIS_URL ?? "",
  },
} as const;