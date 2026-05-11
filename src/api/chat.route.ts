import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { sessionService } from "../services/session.service";
import { llmGateway } from "../services/llm.gateway";
import { memoryService } from "../services/memory.service";
import { assistantPrompt } from "../prompts/assistant.prompt";
import { extractMemoryToSave, isClearMemoryRequest } from "../lib/memory-detector";
import { logger } from "../lib/logger";

const chat = new Hono();

const ChatSchema = z.object({
  message: z.string().min(1).max(4000),
  sessionId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100).optional(), // se omesso usa sessionId
});

chat.post("/", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ChatSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const { message, sessionId } = parsed.data;
  const userId = parsed.data.userId ?? sessionId;
  const start = Date.now();

  // --- gestione comandi di memoria (non chiamano OpenAI) ---

  const factToSave = extractMemoryToSave(message);
  if (factToSave) {
    await memoryService.add(userId, factToSave);
    logger.info({ userId, fact: factToSave }, "memory.saved");
    return c.json({ reply: `Ho salvato: "${factToSave}"` });
  }

  if (isClearMemoryRequest(message)) {
    await memoryService.clear(userId);
    logger.info({ userId }, "memory.cleared");
    return c.json({ reply: "Ho dimenticato tutto quello che sapevo su di te." });
  }

  // --- chat normale ---

  const [history, memories] = await Promise.all([
    sessionService.get(sessionId),
    memoryService.getAll(userId),
  ]);

  // inietta le memorie nel system prompt
  const systemPrompt = memories.length > 0
    ? `${assistantPrompt.system}\n\nCose che so sull'utente:\n${memories.map((m) => `- ${m}`).join("\n")}`
    : assistantPrompt.system;

  const userMessage = { role: "user" as const, content: message };
  await sessionService.append(sessionId, userMessage);

  const stream = await llmGateway.stream([...history, userMessage], systemPrompt);

  return streamSSE(c, async (sse) => {
    let fullResponse = "";

    try {
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? "";
        if (text) {
          fullResponse += text;
          await sse.writeSSE({ data: text });
        }
        if (chunk.usage) {
          logger.info({
            sessionId,
            userId,
            promptTokens: chunk.usage.prompt_tokens,
            completionTokens: chunk.usage.completion_tokens,
            totalTokens: chunk.usage.total_tokens,
            latencyMs: Date.now() - start,
          }, "chat.complete");
        }
      }
    } catch (err) {
      logger.error({ err, sessionId }, "stream.error");
      await sse.writeSSE({ data: "[Errore durante la generazione della risposta]" });
      return;
    }

    await sessionService.append(sessionId, { role: "assistant", content: fullResponse });
  });
});

// elenca le memorie salvate per un utente
chat.get("/memories/:userId", async (c) => {
  const userId = c.req.param("userId");
  const memories = await memoryService.getAll(userId);
  return c.json({ userId, memories });
});

export default chat;
