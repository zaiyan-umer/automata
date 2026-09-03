# n8n Agent AI — Context

## What this is

n8n Agent AI is an intelligent, autonomous agent that builds, verifies, and deploys n8n workflows from natural language. Instead of manually dragging nodes on the n8n canvas, users describe what they want—e.g., *"Fetch unread Gmail messages and post them to Slack"*—and the agent handles the entire lifecycle: parsing intent, retrieving exact node documentation via RAG, generating valid n8n JSON, verifying syntax and logic, self-correcting up to three times, and deploying to a live n8n instance.

The target users are developers and automation engineers who know *what* they want to automate but don't want to memorize n8n's node schemas or JSON structure. The agent bridges the gap between intent and executable workflow, with full observability into its reasoning at every step.

Core capabilities: natural language to workflow JSON (create and update), RAG-backed node schema retrieval, deterministic syntax verification, LLM-based logic criticism with self-correction loops, real-time SSE streaming of the agent's "thought process," and one-click deployment to n8n.

## Architecture

The system is a Next.js 16 (App Router) application with a React 19 frontend and a server-side pipeline orchestrated through API routes. The architecture follows a **pipeline pattern** where a single chat request flows through a deterministic sequence of stages, each with its own LLM call and validation gate.

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐     ┌──────────────┐     ┌────────────┐
│  User Msg   │────▶│  Classifier  │────▶│ Intent      │────▶│  Retriever   │────▶│  Generator   │────▶│  Syntax    │
│  (SSE)      │     │  (CREATE vs  │     │  Parser     │     │  (pgvector)  │     │  (Gemini)    │     │  Verify    │
└─────────────┘     │  UPDATE)     │     └─────────────┘     └──────────────┘     └──────────────┘     └────────────┘
                    └──────────────┘                                                          │
                                                                                            ▼
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐     ┌────────────┐
│  Deployed   │◀───│  Deploy      │◀───│  Critic     │◀───│  (loop back  │◀───│  (fail)    │
│  Workflow   │     │  to n8n      │     │  (LLM QA)   │     │   on fail)   │     └────────────┘
└─────────────┘     └──────────────┘     └─────────────┘     └──────────────┘
```

**Data flow**: The `/api/chat` route (SSE endpoint) owns the pipeline. It builds conversation history, classifies the action (CREATE_NEW vs UPDATE_EXISTING), parses intent into structured fields (intent string, predicted node list, suggested name), retrieves relevant node documentation chunks from PostgreSQL/pgvector, generates workflow JSON, validates syntax, runs the LLM Critic, and on success deploys via n8n's REST API. Failures at any gate feed back into the generator with context for up to 3 retries. All intermediate "thinking" events stream to the client in real time.

The frontend (`useChat` hook) manages conversation state, message rendering with thinking traces, and SSE consumption. Authentication is JWT-based (cookies), with protected API routes for conversations and messages.

## Key modules / domains

**Pipeline Orchestrator** (`app/api/chat/route.ts`) — The central conductor. Owns the SSE stream, sequences the stages, handles retries, and emits thinking events. It's the only component that knows the full pipeline order.

**Intent Classification** (`services/parser/classifier.ts`) — Binary classifier (CREATE_NEW vs UPDATE_EXISTING) using the conversation history. Determines which parser prompt and retrieval strategy to use.

**Intent Parsing** (`services/parser/intent.ts`) — Structured extraction: faithful restatement of user intent, predicted n8n node display names (exactly one trigger required), and a suggested workflow name. Uses different system prompts for create vs update.

**Vector Retrieval** (`services/vector-store/retriever.ts`) — RAG layer over `node_chunks` table (pgvector, 3072-dim Gemini embeddings). Searches by predicted node names + intent. Guarantees per-node coverage by querying each predicted node individually, then merging and sorting by cosine similarity.

**Workflow Generator** (`services/generator/workflow.ts`) — Produces valid n8n JSON from intent + retrieved docs. Enforces strict JSON structure rules via system prompt: positional coordinates, connection keys matching node *names* (not IDs), explicit connection objects, fan-out via Merge nodes. Supports patching existing workflows on retry.

**Syntax Verification** (`services/verification/syntax.ts`) — Deterministic, zero-LLM validator. Checks: unique node names, no dangling connection references, no floating nodes (every node connected when >1 node exists). Fast fail before expensive LLM calls.

**LLM Critic** (`services/verification/llm-critic.ts`) — Semantic QA gate. Evaluates whether the generated workflow actually fulfills the parsed intent. Rejects only for logical gaps explicitly stated in intent (missing nodes, wrong branching, wrong trigger). Explicitly ignores credentials, connection structure, and implied requirements.

**Deployment** (`services/deployment/deploy.ts`) — Thin wrapper around n8n REST API (POST for create, PUT for update). Returns deployed workflow with n8n-assigned ID.

**Data Access Layer** (`services/dal/*.dal.ts`) — Thin Drizzle ORM wrappers for users, conversations, messages, and deployed_workflows tables. No business logic.

**Frontend Chat Hook** (`hooks/useChat.ts`) — Client-side state machine: manages messages (including thinking arrays), conversation switching, SSE parsing, and optimistic UI updates. Syncs server-fetched history with local streaming state.

## Data & state

**Database (PostgreSQL + pgvector)** — Four core tables:
- `users` — email + bcrypt hash (auth)
- `conversations` — user_id FK, name, created_at (sidebar list)
- `messages` — conversation_id FK, role, content, plus metadata columns: `workflowId` (n8n ID), `intent`, `predictedNodes` (JSONB), `actionType`, `attempts`. Indexed on (conversation_id, created_at).
- `node_chunks` — Vector store: `embedding` (vector(3072)), `nodeType`, `displayName`, `operation`, `chunkText`. Primary retrieval source.
- `deployed_workflows` — Audit log: conversation_id, n8n_workflow_id, full workflow JSON, status.

**Client State** — `useChat` holds: active conversation ID, message array (with `thinking[]` and `isComplete` flags), input text, loading states. Conversations and messages fetched via React Query (staleTime 60s). SSE stream updates message state in real time; background refetches merge thinking traces back in.

**n8n as External State** — The deployed workflow lives in n8n. The agent fetches it on UPDATE_EXISTING to patch. n8n is the source of truth for runtime execution; the agent only stores a JSON snapshot in `deployed_workflows`.

## Design rationale

**Pipeline with gates over monolithic prompt** — Breaking generation into classify → parse → retrieve → generate → verify(syntax) → verify(critic) → deploy isolates failure modes. Syntax errors (common with LLMs) are caught cheaply before the Critic. The Critic only sees logically complete workflows.

**RAG with per-node retrieval** — n8n has 400+ nodes with complex schemas. A single global similarity search misses node-specific docs. Querying each predicted node individually guarantees the generator sees the exact parameters for every node it plans to use.

**Self-correction with context replay** — On syntax or critic failure, the generator receives the *broken JSON* + *specific error* + *original context*. This "patch mode" is far more effective than restarting from scratch, because n8n JSON is verbose and the error is usually localized.

**SSE for thought streaming** — The pipeline takes 10–30s. Users need to see progress, not a spinner. SSE is simpler than WebSockets for one-way server→client streaming and works natively with `fetch`/`ReadableStream`.

**Drizzle ORM over Prisma** — Drizzle's SQL-like API maps cleanly to pgvector operations (cosine distance via `sql` template tags). No heavy migration engine needed for this schema size.

**Laminar AI for observability** — Every LLM call (classify, parse, generate, critic) is traced with `experimental_telemetry`. Critical for debugging why the agent made a specific node choice or why the Critic rejected a workflow.

**n8n API deployment over file import** — n8n's REST API creates/updates workflows atomically and returns the live workflow ID immediately. File import would require instance restart or manual activation.

## Notable constraints / gotchas

- **Node names must be unique** — The syntax validator enforces this because n8n's connection object uses names as keys. The generator's `sanitizeNodeIds` ensures UUIDs for `id` fields, but `name` is the semantic key.
- **Connection structure is brittle** — n8n expects `connections: { "SourceNode": { "main": [ [ { "node": "Target", "type": "main", "index": 0 } ] ] } }`. The generator's system prompt encodes this; deviations cause syntax failures.
- **Critic does not validate connections** — That's the syntax verifier's job. The Critic only checks logical completeness against intent.
- **UPDATE_EXISTING requires prior workflowId** — The handler fetches the last assistant message with a `workflowId` from history. If the conversation has no deployed workflow, update fails.
- **Embedding dimension fixed at 3072** — Matches `gemini-embedding-001`. Changing models requires migration.
- **Max 3 retries per gate** — Hardcoded in create/update handlers. Increasing risks long latency; decreasing reduces self-correction capability.
- **No streaming from n8n API** — Deployment is a blocking HTTP call. The pipeline emits a "Deploying..." thinking event but cannot stream n8n's response.

## Key files to read first

1. `app/api/chat/route.ts` — Pipeline entry point; shows the full stage sequence and SSE event protocol.
2. `services/handlers/create.ts` — Create pipeline with retry loop, gate ordering, and feedback plumbing.
3. `services/handlers/update.ts` — Update pipeline; shows fetch-then-patch pattern and critic with original intent.
4. `services/generator/workflow.ts` — Generator prompt construction, JSON extraction, internal retries.
5. `services/verification/syntax.ts` — The deterministic rules that define "valid n8n JSON."
6. `services/verification/llm-critic.ts` — Critic prompt and approval schema; the semantic quality gate.
7. `services/vector-store/retriever.ts` — Per-node RAG retrieval with pgvector cosine similarity.
8. `services/parser/intent.ts` — Structured intent extraction; the contract between parser and generator.
9. `hooks/useChat.ts` — Client-side SSE consumption, message state machine, thinking trace rendering.
10. `db/schema/node_chunks.ts` — Vector store schema; explains what metadata is available for retrieval.

## Glossary

- **n8n** — Fair-code workflow automation platform (self-hostable). The target runtime for generated workflows.
- **Node** — n8n's atomic unit (trigger, action, logic). Each has a `displayName` (e.g., "Gmail", "IF", "Merge").
- **Workflow JSON** — n8n's canonical format: `{ nodes: [], connections: {} }`. What the agent generates.
- **RAG** — Retrieval-Augmented Generation. Here: embed query → search pgvector → inject docs into generator prompt.
- **pgvector** — PostgreSQL extension for vector similarity search (cosine distance).
- **SSE** — Server-Sent Events. Unidirectional HTTP streaming used for real-time thought display.
- **Critic** — LLM QA step that evaluates workflow logic against parsed intent (not syntax).
- **Fan-out / Merge pattern** — n8n requirement: when a node must receive data from both branches of an IF, a Merge node must sit between them.