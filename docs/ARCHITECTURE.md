# ARCHITECTURE.md — Automata System Design

## 1. System Overview

**What it does:** Automata turns a plain-English request — *"fetch unread Gmail messages and post them to Slack"* — into a live, running n8n workflow. The user never touches n8n's drag-and-drop canvas or writes a line of workflow JSON by hand. They describe the outcome; the agent figures out the nodes, the connections, the parameters, checks its own work, and deploys.

**Mental model — think of it as a translator with a proofreader standing over its shoulder.** A human speaks in intent ("I want X to happen"). n8n only understands a very rigid, verbose JSON dialect. Automata's job is to translate one into the other correctly, on the first try if possible, and to catch its own mistakes before anyone else sees them. That's why the system isn't "one big AI call that outputs a workflow" — it's a **pipeline of narrow specialists**, each doing one small job well, each checking the previous specialist's work before passing it on. This is the same reasoning behind an assembly line over one person building a whole car alone: smaller jobs are easier to verify, easier to debug, and easier to improve independently.

**Who it's for:** developers and automation engineers who know *what* they want automated but don't want to memorize n8n's 400+ node schemas.

## 2. Module Directory Map

```
app/
├── api/
│   ├── chat/route.ts                 → SSE pipeline entry point (THE conductor)
│   ├── auth/{login,logout,me,register}/route.ts   → JWT-cookie auth endpoints
│   ├── conversations/route.ts        → list/create conversations
│   ├── conversations/[id]/messages/route.ts        → message history per conversation
│   └── users/[userId]/conversations/route.ts
├── login/, signup/                   → auth pages
├── page.tsx                          → main chat UI
├── layout.tsx, providers.tsx         → app shell, React Query provider

services/                              → all pipeline & business logic lives here
├── parser/
│   ├── classifier.ts                 → Stage 1: CREATE_NEW vs UPDATE_EXISTING
│   └── intent.ts                     → Stage 2: intent string + predicted nodes + name
├── vector-store/
│   └── retriever.ts                  → Stage 3: per-node pgvector RAG lookup
├── generator/
│   └── workflow.ts                   → Stage 4: intent + docs → n8n workflow JSON
├── verification/
│   ├── syntax.ts                     → Stage 5: deterministic, zero-LLM structural check
│   └── llm-critic.ts                 → Stage 6: LLM semantic QA gate
├── deployment/
│   └── deploy.ts                     → Stage 7: n8n REST API (POST/PUT), fetch-for-update
├── handlers/
│   ├── create.ts                     → orchestrates the full CREATE_NEW pipeline + retries
│   └── update.ts                     → orchestrates UPDATE_EXISTING (fetch existing → patch)
└── dal/
    ├── users.dal.ts, conversations.dal.ts, messages.dal.ts  → thin Drizzle wrappers, no logic

db/
├── connection.ts                     → Postgres/Drizzle connection setup
└── schema/
    ├── users.ts, conversations.ts, messages.ts
    ├── node_chunks.ts                → pgvector store: node docs + embeddings
    └── deployed_workflows.ts         → audit log of every deployed workflow JSON

hooks/
└── useChat.ts                        → client state machine: SSE parsing, message state,
                                          thinking traces, optimistic UI

utils/
├── prompts.ts                        → LLM system prompts (classifier, parser, generator, critic)
├── sanitize.ts                       → node ID sanitization for generated JSON
├── history.ts, apiClient.ts, auth.ts → conversation history building, HTTP client, JWT helpers
└── ingestion/                        → offline scripts that embed n8n node docs into node_chunks

components/
├── auth/                             → login/signup forms
└── ui/                               → shadcn-based design system primitives

proxy.ts                              → Next.js middleware: JWT cookie check on protected routes
docker-compose.yml                    → nginx + app + n8n, three-container local stack
Dockerfile                            → multi-stage build (builder → runner)
nginx.conf                            → reverse proxy / TLS termination config
```

**Entry points to read first**, in order:
1. `app/api/chat/route.ts` — the pipeline conductor, full stage sequence and SSE event protocol.
2. `services/handlers/create.ts` and `services/handlers/update.ts` — the actual gate ordering and retry loop.
3. `services/generator/workflow.ts` and `services/verification/llm-critic.ts` — where most of the interesting LLM behavior lives.
4. `hooks/useChat.ts` — how the frontend consumes the SSE stream.

## 3. Data Flow & Connections

### 3.1 The pipeline, stage by stage

```
User message (SSE POST to /api/chat)
        │
        ▼
┌───────────────┐   binary decision: does this conversation already
│  Classifier   │   have a deployed workflow the user is modifying,
│               │   or are they starting fresh?
└───────┬───────┘
        ▼
┌───────────────┐   extracts: intent string (what the user actually
│ Intent Parser │   wants), predicted node list (which n8n nodes are
│               │   probably needed), suggested workflow name
└───────┬───────┘
        ▼
┌───────────────┐   for EACH predicted node, queries pgvector
│   Retriever   │   individually for that node's docs, then merges
│  (pgvector)   │   all results by cosine similarity
└───────┬───────┘
        ▼
┌───────────────┐   given intent + retrieved docs, produces the
│   Generator   │   actual n8n workflow JSON (nodes + connections)
│   (Gemini)    │
└───────┬───────┘
        ▼
┌───────────────┐   deterministic, no LLM: unique names? no dangling
│Syntax Verifier│   connections? no floating/disconnected nodes?
└───────┬───────┘
        │ fail → back to Generator with error context (patch mode)
        ▼
┌───────────────┐   LLM judgment call: does this workflow actually
│    Critic     │   fulfill the parsed intent? (ignores credentials,
│   (LLM QA)    │   connection structure, and unstated requirements)
└───────┬───────┘
        │ fail → back to Generator with error context (patch mode)
        ▼
┌───────────────┐   n8n REST API — POST to create, PUT to update.
│    Deploy     │   Returns the live n8n-assigned workflow ID.
└───────────────┘
```

Failures at the Syntax or Critic gate don't restart from scratch — they loop back to the Generator carrying the **broken JSON + specific error + original context** ("patch mode"), capped at 3 retries. This matters: n8n JSON is verbose, and re-generating from zero on every retry would be slow and would throw away a workflow that might be 95% correct.

### 3.2 Where state lives

- **Postgres (`users`, `conversations`, `messages`, `node_chunks`, `deployed_workflows`)** — the system of record for everything except the workflow's live runtime behavior. `messages` carries pipeline metadata inline (`workflowId`, `intent`, `predictedNodes` as JSONB, `actionType`, `attempts`), so a message row is both a chat bubble and an audit trail entry.
- **n8n itself** — the source of truth for what a deployed workflow actually *does* at runtime. Automata only keeps a JSON snapshot (`deployed_workflows`); if you want ground truth on current behavior, that lives in n8n, not the app DB.
- **Client (`useChat` hook)** — active conversation ID, in-memory message array (each message can carry a `thinking[]` array for the SSE trace and an `isComplete` flag), input state. React Query handles conversation/message fetching (60s staleTime); the SSE stream updates state live, then a background refetch reconciles.

### 3.3 Request lifecycle, concretely

1. Browser POSTs to `/api/chat`, opens an SSE connection.
2. `proxy.ts` middleware checks the `token` cookie via `jose.jwtVerify` before the request reaches the route handler. No valid JWT → 401 (API) or redirect to `/login` (page).
3. `route.ts` builds conversation history from `messages`, then hands off to `services/handlers/create.ts` or `update.ts` depending on the Classifier's call.
4. Each pipeline stage emits a "thinking" event over the SSE stream as it runs — this is what the UI renders as the agent's visible reasoning trace, not just a spinner.
5. On success, `deploy.ts` calls n8n's REST API and the response (including the n8n-assigned workflow ID) is written back into the `messages` row and `deployed_workflows`.

## 4. Design Choices & Patterns

**Pipeline-with-gates over one monolithic prompt.**
Why: splitting classify → parse → retrieve → generate → verify(syntax) → verify(critic) → deploy isolates failure modes. A cheap deterministic check (syntax) runs before an expensive LLM check (critic), so bad output is rejected before paying for more LLM calls. This also means each stage can be independently measured and independently improved — see `automata-improvement-plan.md` for why that isolation is the entire premise of the eval strategy.
*Trade-off:* more sequential LLM calls per request than a single-shot prompt would use — a deliberate accuracy-for-latency/cost trade that scale/speed work has to respect, not silently undo.

**RAG with per-node retrieval, not one global search.**
Why: n8n has 400+ node types with distinct schemas. One similarity search across "the whole intent" tends to surface docs for the most prominent node and miss docs for secondary ones. Querying each predicted node individually guarantees the Generator sees parameter-level docs for every node it's about to use.
*Trade-off:* N similarity searches per request instead of 1 (N = predicted node count) — more DB load at scale, in exchange for retrieval accuracy.

**Self-correction via "patch mode," not restart-from-scratch.**
Why: on a syntax or critic failure, the Generator gets the broken JSON + the specific error + the original context, and is asked to fix it — not asked to start over. n8n JSON is long and the actual bug is usually localized to one node or one connection; patch mode lets the model focus its edit instead of re-deriving the whole structure.

**SSE over WebSockets for the "thinking" stream.**
Why: the pipeline takes 10–30 seconds end to end and users need visible progress, not a spinner. The data only flows server → client, so SSE (simpler than WebSockets, works natively with `fetch`/`ReadableStream`) is the right-sized tool — no bidirectional channel is needed.

**No structural diffing for workflow correctness — ever.**
Why: two structurally different workflows (an `IF` node vs a single-case `Switch`; an inline filter vs a downstream Filter node) can both be entirely correct. Diffing against a "golden" JSON produces false negatives on legitimate variation. This is why the Critic exists as a semantic judge instead — and why any future eval work has to grade *behavior*, not *shape* (see the proxy/mock-interception verification approach in `automata-improvement-plan.md` §6.2).

**The Critic's scope is deliberately narrow.**
It only rejects for logical gaps explicitly implied by the stated intent (missing node, wrong branch, wrong trigger). It intentionally does not check credentials, connection structure, or unstated requirements — that's the Syntax Verifier's job for structure, and out of scope entirely for the rest. Knowing this boundary matters: "Critic approved" is not the same claim as "this workflow will run correctly."

**Drizzle ORM over Prisma.**
Why: Drizzle's SQL-like API maps directly onto pgvector's cosine-distance operations via `sql` template tags, without a heavy migration engine that this schema's size doesn't need.

**n8n REST API deployment over file import.**
Why: the REST API creates/updates a workflow atomically and hands back a live workflow ID immediately. File-based import would require an instance restart or manual activation — unacceptable for a "chat and it's live" experience.

**Three-container local stack (nginx + app + n8n) via Docker Compose.**
nginx sits in front for reverse-proxy/TLS-termination duties; the Next.js app and n8n are separate containers. Inter-container calls (app → n8n) must use the Compose service name (`n8n`) as the hostname — `localhost` refers to the container itself, not its neighbor. See `MEMORY.md` for the specific bug this has already caused.