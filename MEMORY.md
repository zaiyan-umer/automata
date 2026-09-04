# MEMORY.md — Project State & Continuous Learning

This file is the project's working memory. `ARCHITECTURE.md` describes what the system *is*; this file tracks what's *happening* — current roadmap, standing mental models, and a running log of things learned the hard way. Every agent working in this repo is expected to read this before starting and append to it before finishing (see `AGENTS.md` — this is mandatory, not optional).

---

## 1. Active Roadmap

**Governing principle for everything below:** *evals before optimization.* No speed or scale change ships until there's a way to measure, numerically, whether it broke accuracy.

### Eval build-out (current focus)

Planned sequence:
1. Action classifier + intent parser evals
2. LLM Critic eval
3. Retrieval eval
4. Proxy/mock server (needed before steps 5–6)
5. Workflow generator eval
6. End-to-end (E2E) evals

**⚠️ Open tension, unresolved:** the improvement plan itself argues the Critic eval is the *cheapest* step (~1 day) and should run *first*, because several other evals reuse Critic-like judgment and inherit its untrustworthiness silently if it's skipped. The sequence above currently places it at step 2, not step 1. Nobody has yet answered: **if the Critic eval (run later) turns up a high false-positive rate, does that contaminate the evals already built in steps 1 and earlier, or does it only undermine trust in the production system?** Resolve this before treating steps 1–2 results as final — don't just proceed past it silently.

### Key architectural decisions already made (don't relitigate without new evidence)

- **Verification mechanism for E2E evals: proxy/mock interception.** Chosen over structural diffing (fails on legitimate structural variation between equally-correct workflows) and over real sandbox accounts (unsafe, unrepeatable, needs live credentials and state teardown). The workflow runs for real against a mock network edge — every node still resolves its own expressions against real upstream data; only the outbound third-party HTTP call is intercepted.

### Docker / infrastructure fixes (queued, not yet done)

- `N8N_URL=http://localhost:5678` is wrong inside Docker — must be `http://n8n:5678` (Compose service name / Docker's internal DNS). Confirmed live in `services/deployment/deploy.ts`, which reads `process.env.N8N_URL` server-side.
- `LMNR_PROJECT_API_KEY` is baked into the Dockerfile as a build-time `ARG` (`ARG LMNR_PROJECT_API_KEY=xyz`) — confirmed in the repo's `Dockerfile`. This is a real secret-leakage risk (build args can end up in image layer history / build logs) and should move to a runtime environment variable via `.env` / Compose instead.
- **Open question, not yet checked:** is n8n ever called from a *client-side* code path, as opposed to only from server-side API routes (`services/deployment/deploy.ts`, which runs server-side)? If any client-side code ever calls the internal Docker URL directly, it will fail in the browser, since `http://n8n:5678` only resolves inside the Compose network. Worth a repo-wide grep for `N8N_URL` usage outside `services/` before considering this closed.

---

## 2. Project Knowledge & Mental Models

**The pipeline is an assembly line, not a single craftsman.** Each stage (Classifier, Intent Parser, Retriever, Generator, Syntax Verifier, Critic) does one narrow job and hands off. This is why per-stage evals matter more than they might seem to: if the end-to-end pass rate drops, you want to know *which station on the line* is slipping, not just that "the car came out wrong."

**Errors compound multiplicatively, not additively.** If five stages are each ~90% reliable individually, end-to-end reliability is closer to 0.9⁵ ≈ 59%, not 90%. This is the mathematical justification for building per-stage evals at all — without them, a low end-to-end score gives zero signal about where the loss is happening.

**"Correct" for a generated workflow is a behavioral claim, not a structural one.** Two workflows that look completely different in JSON can both be right (different node choices, same outcome). This is why the whole eval strategy pivots on execution-based verification (proxy/mock interception) instead of comparing JSON shapes — see `ARCHITECTURE.md` §4 and `automata-improvement-plan.md` §6.2 for the full reasoning and the alternatives that were explicitly rejected.

**The Critic and any future LLM-judge eval share the same trust problem.** Any LLM used to grade correctness (the production Critic, or an eval's LLM judge) must itself be validated against a human-labeled golden set before its verdicts are trusted anywhere else. If the eval's judge is the same model family as the production Critic, agreement between them proves *consistency*, not *correctness* — they can share blind spots.

**Redis atomicity via Lua (applies if/when caching or job-queue work touches Redis).** Multi-command sequences aren't safe under concurrent workers; in-process locks don't work across independent processes. Lua scripts run on Redis's single thread, eliminating network round-trips between commands and giving the strongest available atomicity guarantee. Relevant if F9 (semantic caching) or any BullMQ-adjacent work gets picked up.

**`localhost` inside a container means "this container," not "the other one."** Every inter-container call in this stack (app → n8n) has to go through the Compose service name. This has already caused a real bug in this project (see Docker fixes above) — treat any new `localhost` reference to another service as a bug on sight.

---

## 3. Learnings & Discoveries Log

*Append new entries here as they're found. Newest at the top. Include enough context that someone with zero memory of this session can act on the entry.*

- **[Repo audit]** `AGENTS.md` in the repo root, prior to this documentation pass, contained only an auto-generated Next.js version-mismatch notice — no actual project guardrails existed. That notice has been preserved at the top of the new `AGENTS.md` since it's tooling-generated and still relevant (this Next.js version has non-standard APIs vs. training-data expectations).
- **[Repo audit]** Confirmed via source inspection (not just `context.md`) that the module map in `ARCHITECTURE.md` matches the actual repo structure exactly: `services/{parser,vector-store,generator,verification,deployment,handlers,dal}`, `db/schema/{users,conversations,messages,node_chunks,deployed_workflows}.ts`, `app/api/{chat,auth,conversations,users}`.
- **[Repo audit]** `docker-compose.yml` runs three services — `nginx` (port 80, reverse proxy via `nginx.conf`), `app` (built from local `Dockerfile`, port 3000 internal), `n8n` (official `n8nio/n8n` image, port 5678 internal, `N8N_PATH=/n8n/`). The app depends on n8n at the Compose level; env vars for the app come from a local `.env` file via `env_file`, not from `docker-compose.yml` directly — so the `N8N_URL` fix needs to happen in `.env`, not in the compose file itself.
- **[Repo audit]** Auth is JWT-in-cookie, enforced by Next.js middleware (`proxy.ts`) using `jose.jwtVerify` against `JWT_SECRET`, applied via a route matcher (`/`, `/api/chat/:path*`, `/chat/:path*`). API routes get a 401 JSON response on missing/invalid token; page routes get redirected to `/login`.

---

## 4. Next Steps

1. **Resolve the Critic-eval ordering question** (see Active Roadmap above) before building further on top of steps 1–2 — decide explicitly whether Critic validation needs to move to step 1, and document the decision here once made.
2. **Fix `N8N_URL`** in the relevant `.env` (or Compose-level env injection) to use `http://n8n:5678` instead of `localhost`.
3. **Move `LMNR_PROJECT_API_KEY`** out of the Dockerfile `ARG`/`ENV` pattern and into a runtime-only environment variable.
4. **Grep for client-side `N8N_URL` usage** to close the open question about whether any browser-side code path depends on the internal Docker hostname.
5. Once the above infra items are closed, resume the eval sequence at whichever step the Critic-ordering decision lands on.