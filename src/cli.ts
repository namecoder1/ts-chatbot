import * as readline from "readline";
import * as crypto from "crypto";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const BASE_URL = process.env.API_URL ?? "http://localhost:3000";
const API_KEY  = process.env.API_SECRET ?? "";
const sessionId = crypto.randomUUID();

// userId fisso per questo profilo — cambia il valore per simulare utenti diversi
const userId = process.env.USER_ID ?? "default-user";

const GREEN  = "\x1b[32m";
const CYAN   = "\x1b[36m";
const GRAY   = "\x1b[90m";
const BOLD   = "\x1b[1m";
const RESET  = "\x1b[0m";

const headers = {
  "Content-Type": "application/json",
  ...(API_KEY && { "x-api-key": API_KEY }),
};

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});

async function sendMessage(message: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ message, sessionId, userId }),
    });
  } catch {
    console.error(`\n${GRAY}[Errore: server non raggiungibile su ${BASE_URL}]${RESET}\n`);
    return;
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error(`\n${GRAY}[Errore ${response.status}: ${body}]${RESET}\n`);
    return;
  }

  const contentType = response.headers.get("content-type") ?? "";

  // risposta JSON (es. conferma salvataggio memoria)
  if (contentType.includes("application/json")) {
    const json = await response.json() as { reply?: string };
    console.log(`${CYAN}Assistant:${RESET} ${json.reply ?? JSON.stringify(json)}\n`);
    return;
  }

  // risposta streaming SSE
  if (!response.body) return;
  process.stdout.write(`${CYAN}Assistant:${RESET} `);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (line.startsWith("data: ")) process.stdout.write(line.slice(6));
    }
  }

  if (buffer.startsWith("data: ")) process.stdout.write(buffer.slice(6));
  process.stdout.write("\n\n");
}

async function listMemories(): Promise<void> {
  try {
    const res = await fetch(`${BASE_URL}/chat/memories/${userId}`, { headers });
    const data = await res.json() as { memories: string[] };
    if (data.memories.length === 0) {
      console.log(`${GRAY}Nessuna memoria salvata.${RESET}\n`);
    } else {
      console.log(`${CYAN}Memorie salvate:${RESET}`);
      data.memories.forEach((m, i) => console.log(`  ${i + 1}. ${m}`));
      console.log();
    }
  } catch {
    console.error(`${GRAY}[Errore nel recupero delle memorie]${RESET}\n`);
  }
}

function prompt(): void {
  rl.question(`${GREEN}Tu:${RESET} `, async (input) => {
    const message = input.trim();

    if (!message) { prompt(); return; }

    if (message === "/exit" || message === "/quit") {
      console.log(`\n${GRAY}Sessione terminata.${RESET}`);
      rl.close();
      process.exit(0);
    }

    if (message === "/clear") { console.clear(); prompt(); return; }

    if (message === "/memories") { await listMemories(); prompt(); return; }

    if (message === "/help") {
      console.log(`\n${GRAY}Comandi disponibili:
  /memories  → mostra le memorie salvate
  /clear     → pulisce lo schermo
  /exit      → chiude il programma

Trigger memoria (esempi):
  ricorda che mi chiamo Tobi
  salva che preferisco risposte brevi
  dimentica tutto${RESET}\n`);
      prompt();
      return;
    }

    await sendMessage(message);
    prompt();
  });
}

console.log(`\n${BOLD}Chatbot CLI${RESET}`);
console.log(`${GRAY}Utente: ${userId} | Sessione: ${sessionId}${RESET}`);
console.log(`${GRAY}Scrivi /help per i comandi disponibili${RESET}\n`);
prompt();
