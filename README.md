# chatbot-ts

A production-ready chatbot API built with **Hono** and the **OpenAI SDK**, featuring streaming responses, per-user persistent memory, Redis-backed sessions, rate limiting, and an interactive CLI.

## Architecture

```
Client (CLI / HTTP)
        │
        ▼
  [index.ts]
  ├── Auth middleware (x-api-key)
  ├── Rate limiter (20 req/min per IP)
  └── /chat router
           │
           ▼
  [chat.route.ts]
  ├── Memory detector  ──► save/clear user facts
  ├── Session service  ──► conversation history
  ├── Memory service   ──► long-term user facts
  └── LLM Gateway      ──► OpenAI streaming (SSE)
```

Each concern lives in its own layer so you can swap any piece independently (e.g. replace OpenAI with another provider by only editing `llm.gateway.ts`).

| Layer | File | Responsibility |
|---|---|---|
| Config | `src/config/index.ts` | All env vars in one place |
| Session | `src/services/session.service.ts` | Per-session conversation history |
| Memory | `src/services/memory.service.ts` | Persistent per-user facts |
| LLM Gateway | `src/services/llm.gateway.ts` | Single point of contact with OpenAI |
| Prompt | `src/prompts/assistant.prompt.ts` | Versioned system prompt |
| Memory Detector | `src/lib/memory-detector.ts` | Regex triggers for save/clear facts |
| Logger | `src/lib/logger.ts` | Structured logging via pino |
| Redis Client | `src/services/redis.client.ts` | Optional Redis connection with fallback |
| API Route | `src/api/chat.route.ts` | Request orchestration |
| Entry Point | `src/index.ts` | Middleware, routing, server startup |

## Features

- **Streaming** — responses are streamed token by token via Hono's `streamSSE`
- **Session memory** — conversation history per `sessionId`, capped at 20 messages, TTL 24h
- **User memory** — long-term facts per `userId` injected into the system prompt (e.g. "ricorda che mi chiamo Tobi")
- **Redis** — sessions and memories stored in Redis when available; automatic fallback to in-memory / JSON file
- **Token logging** — prompt/completion/total tokens and latency logged after each response
- **Rate limiting** — 20 requests per minute per IP, in-memory
- **Auth** — optional `x-api-key` header check (set `API_SECRET` in `.env.local` to enable)
- **Input validation** — Zod rejects malformed requests with 400 before hitting any logic
- **Graceful shutdown** — SIGTERM/SIGINT wait for in-flight requests before exiting

## Project structure

```
chatbot-ts/
├── src/
│   ├── config/
│   │   └── index.ts                   # env vars
│   ├── services/
│   │   ├── redis.client.ts            # optional Redis connection
│   │   ├── session.service.ts         # conversation history
│   │   ├── memory.service.ts          # long-term user facts
│   │   └── llm.gateway.ts             # OpenAI client
│   ├── prompts/
│   │   └── assistant.prompt.ts        # system prompt
│   ├── lib/
│   │   ├── logger.ts                  # pino logger
│   │   └── memory-detector.ts         # save/clear trigger regex
│   ├── api/
│   │   └── chat.route.ts              # POST /chat, GET /chat/memories/:userId
│   ├── cli.ts                         # interactive terminal client
│   └── index.ts                       # server entry point
├── data/
│   └── memories.json                  # file fallback for memories
├── package.json
├── tsconfig.json
└── .env.local
```

## Setup

Requires Node.js 20+.

```bash
git clone <repo-url> && cd chatbot-ts
npm install
```

Create `.env.local`:

```env
OPENAI_API_KEY=sk-...
PORT=3000

# Optional — uncomment to enable
# API_SECRET=your-secret-key
# REDIS_URL=redis://localhost:6379
# LOG_LEVEL=info
```

## Running

```bash
# Start the API server (watch mode)
npm run dev

# Start the interactive CLI (in a separate terminal)
npm run chat
```

## API

### `POST /chat`

Send a message and receive a streamed SSE response.

```json
{
  "message": "Ciao, chi sei?",
  "sessionId": "user-123",
  "userId": "tobi"
}
```

`userId` is optional — defaults to `sessionId` if omitted.

**Memory commands** (intercepted before calling OpenAI):

| Message | Effect |
|---|---|
| `ricorda che <fact>` | Saves `<fact>` to user memory |
| `salva che <fact>` | Same |
| `tieni a mente che <fact>` | Same |
| `dimentica tutto` | Clears all user memory |

Returns `{"reply": "..."}` (JSON) for memory commands, SSE stream for normal messages.

### `GET /chat/memories/:userId`

Returns all saved facts for a user.

```json
{
  "userId": "tobi",
  "memories": ["mi chiamo Tobia", "sono uno sviluppatore Full-Stack"]
}
```

### `GET /health`

```json
{ "status": "ok", "uptime": 42.3 }
```

## CLI

```
Chatbot CLI
Utente: default-user | Sessione: <uuid>
Scrivi /help per i comandi disponibili

Tu: ciao
Assistant: Ciao! Come posso aiutarti?
```

Available commands:

| Command | Description |
|---|---|
| `/memories` | List saved memories for the current user |
| `/clear` | Clear the terminal screen |
| `/exit` / `/quit` | Exit the CLI |
| `/help` | Show help |

The CLI reads `USER_ID` and `API_SECRET` from `.env.local`. Set `USER_ID` to simulate different users.

## Storage fallback strategy

| Store | Redis available | Redis unavailable |
|---|---|---|
| Sessions | `chatbot:session:{id}` key, TTL 24h | In-memory `Map` |
| Memories | `chatbot:memory:{id}` key | `data/memories.json` file |

## Dependencies

| Package | Purpose |
|---|---|
| `hono` | Web framework |
| `@hono/node-server` | Node.js adapter for Hono |
| `openai` | OpenAI SDK |
| `ioredis` | Redis client (optional) |
| `pino` + `pino-pretty` | Structured logging |
| `zod` | Schema validation |
| `tsx` | TypeScript runner (dev) |
