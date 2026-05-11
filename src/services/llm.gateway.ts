import OpenAI from "openai";
import { config } from "../config";

const client = new OpenAI({
  apiKey: config.openai.apiKey,
  maxRetries: 3,    // retry automatico su 429 / 500 con backoff esponenziale
  timeout: 30_000,  // abbandona la richiesta dopo 30 secondi
});

type Message = { role: "user" | "assistant" | "system"; content: string };

export const llmGateway = {
  async stream(messages: Message[], systemPrompt: string) {
    return client.chat.completions.create({
      model: config.openai.model,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
      stream: true,
      stream_options: { include_usage: true },
    });
  },
};
