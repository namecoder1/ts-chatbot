import { redis } from "./redis.client";

type Message = { role: "user" | "assistant" | "system"; content: string };

const MAX_HISTORY = 20;
const SESSION_TTL = 60 * 60 * 24; // 24 ore in secondi

const memSessions = new Map<string, Message[]>();

const key = (sessionId: string) => `chatbot:session:${sessionId}`;

export const sessionService = {
  async get(sessionId: string): Promise<Message[]> {
    if (redis) {
      const data = await redis.get(key(sessionId));
      return data ? (JSON.parse(data) as Message[]) : [];
    }
    return memSessions.get(sessionId) ?? [];
  },

  async append(sessionId: string, message: Message): Promise<void> {
    const history = await this.get(sessionId);
    const updated = [...history, message].slice(-MAX_HISTORY);
    if (redis) {
      await redis.set(key(sessionId), JSON.stringify(updated), "EX", SESSION_TTL);
    } else {
      memSessions.set(sessionId, updated);
    }
  },

  async clear(sessionId: string): Promise<void> {
    if (redis) {
      await redis.del(key(sessionId));
    } else {
      memSessions.delete(sessionId);
    }
  },
};
