# DevCollab

Real-time collaborative code editor with AI-powered code review.

## Stack

| Layer | Technology |
|---|---|
| Client | React 18, Vite, TypeScript |
| Editor | CodeMirror 6 + y-codemirror.next |
| Real-time sync | Yjs CRDT, y-protocols, y-websocket |
| Server | Node.js, Express, ws |
| Database | MongoDB + Mongoose |
| AI Review | Provider-agnostic (Anthropic, OpenAI, Gemini, Mistral, Ollama) |
| Container | Docker + Docker Compose |

---

## Quick Start (Local — no Docker)

### Prerequisites

- Node.js 20+
- MongoDB running locally on port 27017 **or** skip this and use the in-memory dev mode below

### 1. Server

```bash
cd server
cp ../  .env.example .env     # then fill in LLM_API_KEY
npm install
npm run dev          # requires local MongoDB
# OR
npm run dev:memdb    # no MongoDB needed — spins up in-memory MongoDB automatically
```

Server starts on `http://localhost:4000`.

### 2. Client

```bash
cd client
npm install
npm run dev
```

Client starts on `http://localhost:5173`. The Vite dev server proxies `/rooms` and `/health` to `:4000` automatically — no CORS config needed in dev.

---

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Edit .env: set LLM_PROVIDER and LLM_API_KEY

docker compose up --build
```

- Client: `http://localhost:5173`
- Server: `http://localhost:4000`
- MongoDB: `localhost:27017` (internal only, exposed for dev access)

---

## Environment Variables

All variables live in `server/.env` (copy from `.env.example` at the project root).

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | Server HTTP port |
| `MONGODB_URI` | `mongodb://localhost:27017/devcollab` | MongoDB connection string |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allowed origin |
| `LLM_PROVIDER` | `anthropic` | AI provider: `anthropic` \| `openai` \| `gemini` \| `mistral` \| `ollama` |
| `LLM_API_KEY` | — | API key for the chosen provider |
| `LLM_MODEL` | *(provider default)* | Override the model name |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL (only when `LLM_PROVIDER=ollama`) |
| `OLLAMA_MODEL` | `llama3` | Ollama model name |

**Client build-time variables** (set via Docker ARG or Vite env):

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `""` *(same origin)* | REST API base URL |
| `VITE_WS_URL` | `ws://<hostname>:4000` | WebSocket server URL |

---

## Running Tests

```bash
cd server
npm test               # run all tests once
npm run test:watch     # watch mode
npm run test:coverage  # with coverage report
```

Tests use an in-memory MongoDB (`mongodb-memory-server`) — no external MongoDB required.

---

## Supported Languages

JavaScript, TypeScript, Python, Java, C++, Rust, Go, CSS, HTML, JSON, Markdown, SQL, XML.

---

## Project Structure

```
dev collab/
├── client/
│   ├── src/
│   │   ├── App.tsx                        # Router
│   │   ├── pages/
│   │   │   ├── Home.tsx                   # Create / join room
│   │   │   └── Room.tsx                   # Main editor page (owns Yjs provider)
│   │   ├── components/
│   │   │   ├── Editor/CollabEditor.tsx    # CodeMirror 6 + yCollab
│   │   │   ├── Presence/PresencePanel.tsx # Online participants sidebar
│   │   │   └── ReviewPanel/ReviewPanel.tsx# AI review sidebar
│   │   └── lib/
│   │       ├── api.ts                     # Typed REST client
│   │       ├── languages.ts               # Language registry + CM extensions
│   │       └── user.ts                    # Anonymous identity (localStorage)
│   ├── Dockerfile                         # Multi-stage: Vite build → nginx
│   └── nginx.conf                         # SPA fallback + /rooms proxy
│
├── server/
│   ├── src/
│   │   ├── index.ts                       # Entry point
│   │   ├── app.ts                         # Express app factory
│   │   ├── dev-memdb.ts                   # Dev launcher with in-memory MongoDB
│   │   ├── ws/wsHandler.ts                # Yjs sync + persistence
│   │   ├── llm/                           # LLM adapter system
│   │   │   ├── LLMProvider.ts             # Interface + prompt builders
│   │   │   ├── schema.ts                  # Zod validation for LLM output
│   │   │   ├── index.ts                   # createLLMProvider factory
│   │   │   └── *Adapter.ts                # One file per provider
│   │   ├── models/                        # Mongoose schemas
│   │   └── routes/                        # Express routers
│   └── src/__tests__/                     # Integration + unit tests
│
├── docker-compose.yml
└── .env.example
```
