# Architecture

## Core principle

> **Predictable code wraps the model. The model handles ambiguity.**

If the problem has a single correct answer (route to `/chat/:id`, persist a message, return a PDF) the code is plain TypeScript on the Next.js side. If the problem requires judgment (which framework to apply, what page to scrape, which contradictions are worth surfacing), it goes inside a single `query()` call to the Claude Agent SDK. The interesting complexity lives at the boundary; the SDK handles the agent loop inside it.

There is no LangChain, LangGraph, CrewAI, Temporal, Inngest, or any other orchestration framework. There is no router agent in front of the analyst. One agent, three skills as markdown, in-process MCP tools, one SDK call per turn. That is the entire reasoning layer.

## Request lifecycle

```
                       user question (chat input)
                                  │
                                  ▼
                       ┌──────────────────────┐
                       │ POST /api/.../ask    │
                       │   (SSE stream out)   │
                       └──────────┬───────────┘
                                  │
                                  ▼
                       ┌──────────────────────┐
                       │ lib/agent.ts         │
                       │   askAgent(...)      │
                       │   query() from SDK   │
                       └──────────┬───────────┘
                                  │
                                  ▼
              ┌───────────────────────────────────────┐
              │ Agent SDK loads from cwd:             │
              │   .claude/agents/brandlens-analyst/   │
              │   ├── CLAUDE.md   (identity, rules)   │
              │   ├── .claude/skills/  (3 skills)     │
              │   └── docs/   (KB, 8 framework files) │
              └───────────────────┬───────────────────┘
                                  │
                                  ▼
                       ┌──────────────────────┐
                       │ Agent picks tools:   │
                       │  - Read/Glob/Grep KB │
                       │  - scrape_url (FC)   │
                       │  - search_web (Exa)  │
                       └──────────────────────┘
```

The agent decides everything via tool use. `inferSkill()` in `lib/agent.ts` is ONLY for the UI tag in the sidebar, not for routing logic.

## Skills as markdown

Each skill is a markdown file the model reads at the start of a relevant task:

- `knowledge-qa.md` — answer conceptual questions about positioning frameworks. Cite via the canonical citation table from `CLAUDE.md`. No scrape, no search.
- `analyze-brand.md` — scrape the brand site (1-5 pages, judgment-based), pick 2-4 frameworks, produce a 12-13 section report. Section 13 (Competitor Snapshot) is conditional.
- `find-competitor.md` — find the most positioning-relevant competitor via web search, then run two analyze passes for the side-by-side.

The agent decides which skill applies based on the user's input and the absence/presence of the `include_competitor` flag. No deterministic classifier sits in front of the SDK.

## Knowledge base: read on demand

The 8 framework files in `docs/` are loaded via the `Read` tool each time the agent needs them, not preloaded into the system prompt. Cost: latency adds up (each file read is roughly 1-3s of model processing). Benefit: token efficiency. Each analyze pass uses 2-4 framework files out of 8; preloading all of them would waste tokens 60-70% of the time, and the SDK is built to handle on-demand file access at low overhead.

This is a deliberate design choice documented in the HANDOFF (the agent's "Do NOT cache the KB" rule). If KB grows past 20-30 files, revisit.

## In-process MCP tools

`scrape_url` and `search_web` are defined in `lib/agent.ts` via `tool()` + `createSdkMcpServer()` and registered to the agent under the `brandlens-tools` MCP name. They run inside the same Next.js process. No separate MCP server process, no extra deploy surface, no network hop. The agent invokes them like any other tool, the SDK marshals the call, the wrapper runs Firecrawl or Exa, returns the result.

## Persistence

SQLite via `better-sqlite3` in WAL mode. Lazy singleton via `getDb()` in `lib/db.ts`. The DB is opened the first time a function actually needs it, not at module load. This matters in production: Next.js imports `lib/db.ts` during `npm run build` for static analysis of route data, before the Railway volume is mounted. A top-level `new Database("/data/brandlens.db")` would crash because `/data` does not exist at build time.

Schema:

- `conversations(id, title, skill, created_at, updated_at)`
- `messages(id, conversation_id, role, content, cost, duration_ms, files_read, tools_used, tokens, created_at)`
- `reports(id, conversation_id, url, report_markdown, competitor_url, competitor_report_markdown, created_at)`
- `analysis_cache(id, url_normalized, report_markdown, cached_at)` — 24h TTL for URL → report dedup

`DATABASE_PATH` env var lets the production deploy point at a mounted Railway volume so the DB survives redeploys.

## Streaming

API route `/api/conversations/:id/ask` returns a `text/event-stream`. The backend (`lib/agent.ts:askAgent()`) is an async generator that yields:

- `{type: "skill", skill: "knowledge|analyze|analyze_competitor"}` once at the start (UI tag).
- `{type: "text", text}` for each assistant text block.
- `{type: "tool_use", toolName, toolInput}` for each tool invocation.
- `{type: "done", metadata: {text, cost, duration_ms, files_read, tools_used, tokens}}` at the end.
- `{type: "error", error}` if the SDK throws.

The route wraps each yield in a `data: <json>\n\n` SSE frame. The frontend parses them in `chat-view.tsx` and updates a phase machine for the AgentPipeline component.

### Preamble suppression at the SSE layer

The model occasionally narrates upcoming tool use ("I'll read the Dunford framework..."). To kill this leak, the backend buffers each text block and drops it when (a) a `tool_use` follows AND (b) the buffered text matches a known preamble pattern. This catches narration without affecting legitimate text between tools. Three layers in total: history sanitization, runtime prompt override, and the buffered drop. See `stripAssistantPreamble()` and `isPreambleBlock()` in `lib/agent.ts`.

## Deploying to Railway

Notable gotchas resolved during the M10 deploy:

1. **Lazy DB init is mandatory.** The build phase imports route handlers, which import `lib/db.ts`. If `DATABASE_PATH=/data/brandlens.db` is set in build env, eager `new Database()` will crash with "Cannot open database because the directory does not exist". Lazy `getDb()` defers the open to runtime, after the volume is mounted.

2. **`permissionMode: "bypassPermissions"` does not work as root.** The SDK translates that mode into the `--dangerously-skip-permissions` flag on the underlying `claude` binary. The binary refuses that flag when running as root for security reasons, exiting with code 1 and a single line on stderr: *"--dangerously-skip-permissions cannot be used with root/sudo privileges for security reasons"*. Railway containers run as root by default. The fix is to use a `canUseTool` callback that auto-approves every tool call, which gives the same permissive behavior without triggering the root-incompatible flag.

3. **Volume mount.** A persistent disk mounted at `/data` keeps SQLite alive across redeploys. Ephemeral disk loses everything on every push.

4. **Puppeteer is in `dependencies` but not yet invoked.** PDF generation (M8) is not implemented. To avoid a multi-hundred-megabyte Chromium download during `npm install` on Railway, set `PUPPETEER_SKIP_DOWNLOAD=true` as a build env var.

## Evaluation methodology

`Tools/run-eval.ts` is a Node script (run via `npx tsx Tools/run-eval.ts`) that imports `askAgent()` directly. No HTTP, no dev server, no DB. For each brand it runs 1 analyze + 2 follow-up turns, then invokes a separate `query()` with a judge persona on the analyze report.

**Mechanical metrics** captured per turn (in `mechanicalMetrics()`):

- `preamble_present` — regex over the first 200 chars of the response.
- `em_dash_present` — `[—–]`.
- `banned_vocab` — match against a list (delve, leverage, robust, harness, seamless, tapestry, pivotal, crucial, unlock, navigate, elevate, foster).
- `detected_language` and `language_match` — heuristic comparing EN vs ES keyword density.
- `section_count` — counts only `^## \d+\.` headers (numbered analysis sections, ignoring footer headers like `## Source`).
- `sections_complete` — at least 12 sections in analyze mode (section 13 is conditional on competitor mode).
- Cost, duration, tools used, files read — from the SDK done metadata.

**Judge** (in `Tools/rejudge.ts` and inside `run-eval.ts`):

The current judge is a "senior positioning consultant (McKinsey/BCG-equivalent), 20 years experience, audience-neutral". It rates the analyze report on 5 dimensions (1-5):

1. INSIGHT_DEPTH
2. FRAMEWORK_GROUNDING
3. SPECIFICITY
4. ANALYTICAL_VALUE
5. HONESTY_AND_BALANCE

Earlier rounds used a "preparing a brief for a competitor's strategy team" persona. That judge penalized the audience-neutral agent for not being adversarial enough. Swapping the judge persona alone (no agent changes) moved the avg from 3.87 to 4.33. The lesson is that the judge persona has to match the product's audience or the scores measure mismatch instead of quality.

**Latest scores (2026-05-26, 6 brands, neutral judge):** avg 4.37/5. Per brand: Stripe 4.80, Notion 4.20, Vercel 4.80, Mercadona 3.40, Pepephone 4.80, Glovo 4.20.

## Decision log

Each entry is dated and includes the why. The intent is that a future reader can tell whether a constraint still holds.

- **2026-05-23 — Pivot from Python/FastAPI to Next.js + Agent SDK.** The SDK handles the agent loop natively; Next.js handles persistence and SSE without extra layers. Avoids running two stacks (Node frontend + Python backend) when one runtime can serve both.
- **2026-05-23 — One agent with three skills, not three separate agents.** Skills are markdown the model reads at task start. The agent picks which to apply based on the input. Simpler than a router-plus-specialists topology, and the model is good enough at skill selection.
- **2026-05-23 — Custom tools as in-process MCP, not separate MCP servers.** `scrape_url` and `search_web` live in `lib/agent.ts`. No extra deploy surface, no IPC.
- **2026-05-23 — Read KB on demand, do not cache.** Token efficiency over latency. See "Knowledge base" above.
- **2026-05-26 — `getDb()` singleton instead of top-level `new Database()`.** Forced by Railway's build/runtime split. Documented above.
- **2026-05-26 — `canUseTool` callback instead of `permissionMode: "bypassPermissions"`.** Forced by the binary's root-rejection. Documented above.
- **2026-05-26 — Audience-neutral McKinsey persona for the agent and the judge.** Earlier the agent was "expert brand positioning analyst" with no audience claim, and the judge framed itself for "a competitor's strategy team". Mismatch. Both now share the same audience-neutral framing: a senior consultant whose analysis would be useful to anyone (founder, competitor, investor, consultant).
- **2026-05-26 — Step 1 scrape is judgment-based with a 5-page hard cap, not forced multi-page.** Most users browse the home and the product/landing page. Corporate/About/Sustainability pages serve corporate audiences and rarely improve a positioning analysis. The agent decides which pages to chase based on concrete gaps it can name.

## Open questions

- Why does the `Bash` tool surface in some analyze runs despite not being in `allowedTools`? Either the SDK's `claude_code` preset injects it, or `allowedTools` is not a hard filter. Investigate before any production use where shell access matters.
- Em dashes and `leverage` survive the runtime style overrides in roughly 1-3 brands out of 6. Best fix is probably post-processing in code (strip em/en dashes, substitute banned vocab) before sending text to the client, instead of trying to convince the model harder.
- The KB-author override in `inferSkill()` covers eight named authors. Mostly works, but the classifier still mis-tags some general theory questions as `analyze` when the prompt contains the verb "analizar". A bigger rewrite using the model itself as classifier would be more robust but adds latency and cost. Today's regex is good enough.
- Is Sonnet 4.5 the right model for the analyze skill? Haiku 4.5 is ~10x cheaper. Quality on a 13-section structured report is unknown without an A/B. Worth a 1-brand experiment when cost matters.
