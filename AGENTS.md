# AGENTS.md — Operating Guide for AI Agents

This is the entry point for any agent (Claude, Cursor, Copilot, etc.) working in this repo. Keep it short. Deep context lives in `ARCHITECTURE.md`; live project state lives in `MEMORY.md`. Read both before touching code on anything non-trivial.

## 1. Core Working Rules

- **Automata is a pipeline, not a monolith.** A request moves through six gated stages: Classifier → Intent Parser → Retriever → Generator → Syntax Verifier → Critic → Deploy. Before changing one stage, know what feeds it and what it feeds — see `ARCHITECTURE.md` §3.
- **Don't touch pipeline order or gate logic casually.** The gate sequence (syntax check before the semantic critic, retry-with-context on failure) is a deliberate design choice, not incidental structure. If you think a gate is redundant or misordered, say so and explain the trade-off — don't silently reorder it.
- **No structural diffing for workflow correctness.** Two valid n8n workflows can be structurally different (e.g. an `IF` node vs a single-case `Switch`) and both be correct. Never grade or validate generated workflow JSON by comparing it field-for-field against a "golden" JSON. See `MEMORY.md` for why this matters.
- **Evals before optimization.** Do not refactor the pipeline for speed or scale (caching, parallelizing, merging stages, swapping models) unless there's an eval in place that can tell you, numerically, whether the change broke accuracy. If no eval covers the stage you're touching, flag that gap before proceeding.
- **Respect the node-name contract.** n8n's `connections` object keys workflows by node `name`, not `id`. Never introduce duplicate node names or reference a connection by ID.
- **Never commit secrets as build-time ARGs.** `LMNR_PROJECT_API_KEY` is currently a known offender (baked into the Dockerfile as `ARG LMNR_PROJECT_API_KEY=xyz`) — don't repeat this pattern for new secrets. Runtime env vars via `.env` / Compose only.
- **`localhost` is a trap inside Docker.** Any service-to-service call (app → n8n) must use the Docker Compose service name (e.g. `http://n8n:5678`), never `localhost`. This has bitten this project before.

## 2. Mandatory Memory Loop — READ THIS

**Whenever you discover something not already written down** — a new pattern, an edge case, a setup requirement, a gotcha, a design rationale you had to reconstruct by reading code, or a domain insight — you **MUST** immediately append it to `MEMORY.md` under "Learnings & Discoveries Log," before you consider the task done.

This is not optional and not a "nice to have." This repo is actively evolving, and undocumented knowledge that lives only in one session's context is knowledge that gets re-discovered — expensively — by the next agent or the next person. If you fixed a bug, write down the root cause. If you found a non-obvious behavior, write it down. If you made an architectural judgment call, write down why.

If you're unsure whether something is "worth" recording — record it. A short, low-stakes note costs nothing. A missing one costs someone else a debugging session.

## 3. Task Workflow

**Before writing code:**
1. Read `MEMORY.md` — check "Active Roadmap" and "Next Steps" so you're not duplicating or contradicting in-flight work.
2. Read the relevant section of `ARCHITECTURE.md` for the module(s) you're touching.
3. Read the actual source files for those modules — the docs describe intent, the code is ground truth.

**While making changes:**
4. Keep changes scoped to the stage/module you're working in. Cross-stage changes need explicit justification (see Core Working Rules above).
5. If you touch a gate (Syntax Verifier, Critic, retry logic), consider whether an isolated eval exists for it. If not, note the gap in `MEMORY.md`.

**Before finishing:**
6. Run `npm run lint` and `npm run build` — this is a TypeScript/Next.js app; type errors and lint failures are cheap to catch now, expensive later.
7. Manually trace your change through the pipeline stage order at least once — does it still respect the contract the next stage expects?
8. **Update `MEMORY.md`** with anything learned (see §2), and update "Active Roadmap" / "Next Steps" if you completed or unblocked something.

## 4. Quick References

- Full system design, module map, and data flow → **`ARCHITECTURE.md`**
- Current roadmap, domain mental models, and the running discoveries log → **`MEMORY.md`**
- Deep-dive on the accuracy/scale/speed improvement plan and eval strategy → `automata-improvement-plan.md` (if present in this checkout)