import { redis } from "./redis.client";
import * as fs from "fs/promises";
import * as path from "path";

const DATA_FILE = path.join(process.cwd(), "data", "memories.json");
const redisKey = (userId: string) => `chatbot:memory:${userId}`;

// --- file helpers (fallback quando Redis non è disponibile) ---

async function readStore(): Promise<Record<string, string[]>> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeStore(data: Record<string, string[]>): Promise<void> {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

// --- public API ---

export const memoryService = {
  async getAll(userId: string): Promise<string[]> {
    if (redis) {
      const raw = await redis.get(redisKey(userId));
      return raw ? (JSON.parse(raw) as string[]) : [];
    }
    const store = await readStore();
    return store[userId] ?? [];
  },

  async add(userId: string, fact: string): Promise<void> {
    if (redis) {
      const existing = await this.getAll(userId);
      await redis.set(redisKey(userId), JSON.stringify([...existing, fact]));
    } else {
      const store = await readStore();
      store[userId] = [...(store[userId] ?? []), fact];
      await writeStore(store);
    }
  },

  async clear(userId: string): Promise<void> {
    if (redis) {
      await redis.del(redisKey(userId));
    } else {
      const store = await readStore();
      delete store[userId];
      await writeStore(store);
    }
  },
};
