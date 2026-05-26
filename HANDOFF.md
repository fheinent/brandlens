# BrandLens — Handoff Document

> **HISTORICAL — pre-M7 snapshot from 2026-05-23.** Most of the scaffolding and milestone tracking here is now superseded. Use these instead:
> - `NEXT-SESSION.md` — what to do next when you resume work.
> - `BACKLOG.md` — full pending list, nice-to-haves, open questions.
> - `README.md` — public-facing surface (also at github.com/fheinent/brandlens).
> - `ARCHITECTURE.md` — current design, decision log, evaluation methodology, deploy gotchas.
>
> This file is kept for the historical record of how the project bootstrapped (Python pivot, M7 scaffolding plan, original decisions). The architecture and API surface described below is mostly still accurate, but milestone status and "Pending" sections are stale.

---

## TL;DR

- **Proyecto:** BrandLens — web app con 1 agente embebido (3 skills) que analiza brand positioning. Es Homework del curso de AI Products del usuario + portfolio piece.
- **Stack canónico:** Next.js 15 (App Router, Turbopack) + Claude Agent SDK + SQLite (better-sqlite3) + Tailwind v4 + shadcn/ui + Firecrawl + Exa + Puppeteer.
- **Plan completo:** `/Users/federicoheinen/.claude/plans/mis-comentarios-donde-dice-clever-squid.md`. **NOTA**: el plan menciona Python/FastAPI porque se escribió antes del pivot. El stack actual es Next.js, NO Python. El resto del plan (scope, evals, marcas, secciones del reporte, paleta UI) sigue siendo válido.
- **Estado al 2026-05-23 (snapshot):** backend completo (lib/ + API routes), compila clean, 3 commits limpios. Falta frontend, PDF, deploy.
- **Estado real al 2026-05-26:** M0 → M11 + POST done. Live at https://brandlens-production.up.railway.app. Repo público en github.com/fheinent/brandlens. Ver `NEXT-SESSION.md` para detalle.

---

## Status: done vs pending

### Done (committed)

| Item | Path | Commit |
|---|---|---|
| KB synthesis (8 frameworks + index) | `.claude/agents/brandlens-analyst/docs/*.md` | 1bfc7f7 |
| Agent definition | `.claude/agents/brandlens-analyst/CLAUDE.md` | 37fb3a8 |
| 3 skills | `.claude/agents/brandlens-analyst/.claude/skills/{knowledge-qa,analyze-brand,find-competitor}.md` | 37fb3a8 |
| Next.js scaffold + deps | `package.json`, `next.config.ts`, `tsconfig.json` | 37fb3a8 |
| shadcn/ui setup | `components/ui/{button,scroll-area,badge,input}.tsx`, `lib/utils.ts`, `components.json` | 37fb3a8 |
| SQLite layer | `lib/db.ts` | 37fb3a8 |
| Agent SDK wrapper + custom tools | `lib/agent.ts` (scrape_url via Firecrawl, search_web via Exa) | 37fb3a8 |
| API routes | `app/api/{files,conversations,conversations/[id]/messages,conversations/[id]/ask,conversations/[id]/report}/route.ts` | uncommitted yet |

### Pending

| Milestone | What | Estimated effort |
|---|---|---|
| **M7 — Frontend** (NEXT) | ~10 components, see "Next milestone" below | ~3-4h |
| M8 — PDF generation | Puppeteer + Apple-style HTML template + download button + email placeholder | ~1-2h |
| M9 — Eval pass | Run 10 brands, fix what breaks | ~1-2h |
| M10 — Deploy Railway | Procfile-equivalent, env vars, smoke test | ~30 min - 1h |
| M11 — Docs + demo video | README, ARCHITECTURE.md (Next.js version), screenshots, 2-3 min video | ~1h |
| POST — OS storage | Knowledge synthesis + CLAUDE.md pointer + Decision entry in Personal-OS | ~30 min |

---

## Architecture summary

```
                   user question
                         │
                         ▼
               ┌───────────────────┐
               │ POST /api/.../ask │
               │  (SSE stream)     │
               └─────────┬─────────┘
                         │
                         ▼
              ┌──────────────────────┐
              │ lib/agent.ts         │
              │   askAgent(...)      │
              │   query() from SDK   │
              └──────────┬───────────┘
                         │
                         ▼
       ┌─────────────────────────────────────┐
       │ Agent SDK loads from cwd:           │
       │   .claude/agents/brandlens-analyst/ │
       │   - CLAUDE.md (identity)            │
       │   - .claude/skills/ (3 skills)      │
       │   - docs/ (KB, 8 framework files)   │
       └─────────────────┬───────────────────┘
                         │
                         ▼
              ┌──────────────────────┐
              │ Agent decides:       │
              │ - Read/Glob/Grep KB  │
              │ - scrape_url (FC)    │
              │ - search_web (Exa)   │
              └──────────────────────┘
```

**Key insight (do NOT change without thinking):** the agent decides everything via tool use. There is no separate router classifying inputs. The `inferSkill()` function in `lib/agent.ts` is ONLY for the UI tag, not for routing logic.

---

## Key decisions made (DO NOT relitigate)

1. **Stack: Next.js + Agent SDK** (not Python/FastAPI). Pivoted from Python backend after reading the professor's gist (https://gist.github.com/phuryn/2cf923293ea5ed4c58b25dd6b3dd67d1). The professor wrote this spec for "Knowledge Chatbot" assignment; we follow it.
2. **1 agent with 3 skills** (not 3 separate agents). The skills are markdown files in `.claude/agents/brandlens-analyst/.claude/skills/` and the agent picks which to use based on the user's input.
3. **Custom tools as SDK MCP server**, NOT separate MCP servers. `lib/agent.ts` defines `scrape_url` and `search_web` via `tool()` + `createSdkMcpServer()`. These are in-process, no extra deployment surface.
4. **Repo at `~/Documents/Mis Documentos/Proyectos/brandlens/`** (not `~/Projects/`). Already moved.
5. **No nested git** — BrandLens is its own repo, separate from Personal-OS.
6. **Email feature = placeholder UX in production** (button disabled with tooltip). Local dev uses `smtplib`-equivalent in Node if we get there. Do NOT expose user's Gmail in deploy.
7. **Competitor agent = opt-in via checkbox** in the input bar. Triggers `include_competitor=true` flag passed to the agent.
8. **PDF = Puppeteer**, Apple-style minimal layout. Visual cues via colored left borders on callouts (Strengths green, Gaps amber, Recommendations blue). No fluff, no clutter.
9. **13-section report structure is fixed.** See `.claude/agents/brandlens-analyst/.claude/skills/analyze-brand.md`. All brand analyses must produce all 13 sections in the same order.
10. **10 eval brands** (5 global + 5 Spanish): Stripe, Notion, Linear, Vercel, Figma, Mercadona, El Corte Inglés, Pepephone, Zara, Glovo.
11. **OS storage of the embedded-agents pattern** happens AFTER the implementation, not before. Don't write it now.

---

## Where things are (file map)

```
brandlens/
├── HANDOFF.md                        ← YOU ARE HERE
├── .claude/
│   └── agents/
│       └── brandlens-analyst/
│           ├── CLAUDE.md             ← agent identity + rules
│           ├── .claude/
│           │   └── skills/
│           │       ├── knowledge-qa.md
│           │       ├── analyze-brand.md
│           │       └── find-competitor.md
│           └── docs/                 ← KB, 8 framework files
│               ├── _index.md
│               ├── 01-positioning-ries-trout.md
│               ├── 02-aaker.md
│               ├── 03-blue-ocean.md
│               ├── 04-jtbd-ulwick.md
│               ├── 05-storybrand-miller.md
│               ├── 06-obviously-awesome.md
│               ├── 07-brand-gap.md
│               └── 08-crossing-chasm.md
├── lib/
│   ├── db.ts                         ← SQLite schema + CRUD
│   ├── agent.ts                      ← Agent SDK wrapper + custom tools
│   └── utils.ts                      ← (from shadcn init) cn() helper
├── app/
│   ├── layout.tsx                    ← (TO REWRITE in M7)
│   ├── page.tsx                      ← (TO REWRITE in M7)
│   ├── globals.css                   ← (Tailwind v4 base, edit for palette)
│   └── api/
│       ├── files/route.ts                                  ✓
│       ├── conversations/route.ts                          ✓
│       └── conversations/[id]/
│           ├── messages/route.ts                            ✓
│           ├── ask/route.ts                                 ✓ (SSE streaming)
│           └── report/route.ts                              ✓
├── components/
│   └── ui/                           ← shadcn components (don't touch)
│       ├── button.tsx
│       ├── scroll-area.tsx
│       ├── badge.tsx
│       └── input.tsx
├── next.config.ts                    ← output: "standalone", serverExternalPackages set
├── package.json
├── tsconfig.json
├── .env.example                      ← document all required env vars
├── .gitignore
└── README.md                         ← (from Next.js scaffold, TO REWRITE in M11)
```

---

## Env vars required (`.env`, not committed)

```
ANTHROPIC_API_KEY=sk-ant-...
FIRECRAWL_API_KEY=fc-...
EXA_API_KEY=...
BRANDLENS_ENV=development          # set to "production" on Railway to disable email
# GMAIL_ADDRESS=...                 # only for local dev email feature
# GMAIL_APP_PASSWORD=...
```

`ANTHROPIC_API_KEY` is already in Fede's `~/.zshenv` (108 chars verified). `FIRECRAWL_API_KEY` and `EXA_API_KEY` also in `.zshenv` per MEMORY.md. Reach them from Node via `process.env`.

---

## Next milestone — M7 Frontend (DETAILED, follow exactly)

### Files to create (in this order):

1. **`app/globals.css`** — extend with palette tokens.
   - Background `#FAFAF7` (warm off-white)
   - Foreground `#1a1a1a` (near-black, not pure)
   - Borders `#e5e5e3` (warm gray)
   - Skill accents:
     - `knowledge` → blue `#4a9eed` with light bg `#a5d8ff`
     - `analyze` → green `#22c55e` with light bg `#d3f9d8`
     - `analyze_competitor` → purple `#8b5cf6` with light bg `#d0bfff`
   - Font: Inter via Google Fonts (already in scaffold? verify, add if not)
   - Reference: matches Excalidraw wireframe v1.1

2. **`app/layout.tsx`** — root layout
   - Two-column: fixed sidebar 240px left, main scrollable area right
   - Sidebar component is client-side (uses fetch for conversations list)
   - Set HTML lang, font-family Inter

3. **`components/sidebar.tsx`** (client component)
   - Top: "BrandLens" title (serif, 24px) + "+ new conversation" button
   - Middle: scrollable list of conversations from `GET /api/conversations`, each item shows title (truncated) + skill tag (`<SkillTag>` component). Active item highlighted.
   - Bottom: optional "Knowledge files" section showing files from `GET /api/files` as badges
   - Footer: `embedded agents · sqlite · ts` (homage to professor)

4. **`components/skill-tag.tsx`** — small reusable badge
   - Variants: `knowledge` (blue), `analyze` (green), `analyze_competitor` (purple), `unknown` (gray)
   - Use shadcn `Badge` as base, set colors from globals.css tokens

5. **`app/page.tsx`** — landing
   - If no conversations exist, show a centered "BrandLens" with a "Start a conversation" CTA that POSTs to `/api/conversations` then redirects to `/chat/[id]`
   - If conversations exist, redirect to the most recent one (`/chat/<id>`)

6. **`app/chat/[id]/page.tsx`** — chat view
   - Server component that does the initial fetch of messages
   - Renders `<ChatView>` client component with initial data

7. **`components/chat-view.tsx`** (client) — orchestrator
   - Holds messages state, current streaming state, includeCompetitor checkbox state
   - Renders `<ChatMessages>` + `<ChatInput>`
   - On submit:
     - Optimistic add user message to state
     - POST `/api/conversations/[id]/ask` with `{question, include_competitor}`
     - Read SSE stream (`text/event-stream`), parse `data: {...}\n\n` chunks
     - Stream events into state: `text` appends, `tool_use` shows in `<AgentTimeline>`, `done` finalizes message with metadata
   - Auto-scroll to bottom on new content

8. **`components/chat-messages.tsx`** — render list
   - User messages: right-aligned, blue light bubble (`#a5d8ff` bg, dark text), max 80% width
   - Assistant messages: left-aligned, white card (`bg-white`, `border-[#e5e5e3]`), markdown rendered via `react-markdown` + `remark-gfm`
   - Below each assistant message, render `<MessageMetadata>` (small muted line)
   - For analyze/analyze_competitor skills with a finished report, render `<ReportCard>` after the assistant message

9. **`components/chat-input.tsx`** — input bar
   - shadcn `Input` + shadcn `Button` in a row
   - Below input: small "include competitor comparison" checkbox (use a native `<input type="checkbox">` or shadcn's `Checkbox` if added)
   - Enter to submit, Shift+Enter for newline
   - Disabled while streaming, show a small spinner

10. **`components/agent-timeline.tsx`** — live tool calls (only during streaming, only for analyze modes)
    - Vertical list of tool calls as they happen
    - Each item: tool name + small icon + arg snippet (e.g. "Read docs/03-blue-ocean.md", "scrape_url https://stripe.com")
    - Status: pending dot, running spinner, done checkmark
    - Hides after the message is done if Fede thinks it's too noisy (decide visually)

11. **`components/message-metadata.tsx`** — cost / duration / tools / tokens
    - Small muted text line: `$0.023 · 4.1s · 3 tools · 2,847 tokens`
    - Use shadcn `Badge` variant outline for each

12. **`components/report-card.tsx`** — only for analyze skills
    - Above the 13-section markdown report, show a "Executive Summary" card with just section 1
    - Below: two buttons — `Download PDF` (calls `/api/conversations/[id]/pdf` once M8 is built) and `Send by Email` (disabled in prod with tooltip, see Email decision)
    - In `analyze_competitor` mode, also render a side-by-side view if the report contains section 13 (Competitor Snapshot)

### Order of work for M7

Build in this order, testing as you go:

1. globals.css palette → layout.tsx → sidebar.tsx (skeleton). Verify the sidebar renders.
2. page.tsx + create-conversation flow. Verify "+ new conversation" creates a conv and redirects.
3. chat/[id]/page.tsx + chat-view.tsx + chat-messages.tsx (basic, no streaming yet). Verify messages list renders.
4. chat-input.tsx + SSE streaming wire-up. Verify a basic question gets streamed back from the agent.
5. agent-timeline.tsx + message-metadata.tsx (decorative, lower priority).
6. report-card.tsx + side-by-side render (last, complex).

After M7 you should be able to demo end-to-end: type "what is JTBD?" → see streamed answer with metadata. And "analyze stripe.com" → see timeline of tool calls + the 13-section report.

### Things to verify before declaring M7 done

- [ ] `npm run dev` runs without errors, `http://localhost:3000` loads
- [ ] Creating a conversation from the sidebar works
- [ ] Asking a knowledge question returns a real KB-grounded answer (cite at least one `docs/*.md` file)
- [ ] Asking "analyze stripe.com" produces the 13-section report with real scraped content
- [ ] The skill tag updates correctly per conversation (knowledge / analyze / analyze_competitor)
- [ ] `data.db` is created on first request in project root and survives restarts
- [ ] No TypeScript errors: `npx tsc --noEmit` returns clean

---

## Known issues / things to verify

1. **Agent SDK and `permissionMode: 'bypassPermissions'`** — set in `lib/agent.ts`. Required because no human is at the keyboard to approve tool calls per turn. If the SDK rejects this, try `'acceptEdits'` instead.
2. **`maxTurns: 30`** in agent options — generous but the analyze-brand skill needs ~10-15 tool calls (Read several KB files + scrape + maybe search). If the agent stops early, raise this.
3. **`model: 'claude-sonnet-4-5'`** — verified per Fede's repo conventions. If the SDK errors on the model name, try `'claude-sonnet-4-6'`. Anthropic occasionally renames model aliases.
4. **Firecrawl v4 API** changed from v1 (`scrapeUrl` → `scrape`, no `success` field, throws on failure). `lib/agent.ts` is fixed for v4; if upgraded to v5, re-verify.
5. **Puppeteer (M8)**: in dev runs fine. On Railway: needs `puppeteer-core` + a Chromium build that Railway can install. Likely needs `nixpacks.toml` config. Flag for M10.
6. **`data.db` location**: currently `process.cwd()/data.db`. On Railway, ephemeral disk loses this between deploys. For demo it's fine; if it becomes a real product, add Railway persistent disk.
7. **SSE in production**: Railway supports SSE natively. Some CDNs buffer SSE; we set `X-Accel-Buffering: no` header to prevent that.

---

## Useful commands

```bash
# Open the project
code "/Users/federicoheinen/Documents/Mis Documentos/Proyectos/brandlens"

# Dev server
cd "/Users/federicoheinen/Documents/Mis Documentos/Proyectos/brandlens" && npm run dev

# Type check
npx tsc --noEmit

# Git log
git log --oneline

# Reset SQLite (during dev)
rm -f data.db data.db-journal data.db-wal data.db-shm

# Inspect what the agent has access to
ls -la .claude/agents/brandlens-analyst/docs/
```

---

## Things NOT to do

- Do NOT add Python files. The pivot is final.
- Do NOT create a separate router agent. The one agent decides everything via tool use.
- Do NOT cache the KB in memory. The Agent SDK reads files on demand via Read tool. Pre-loading defeats the design.
- Do NOT enable the email feature in production. Use placeholder UX (disabled button + tooltip).
- Do NOT add any MCP servers beyond the in-process `brandlens-tools`. Out-of-process MCP servers add deploy complexity for zero gain here.
- Do NOT inflate the 13-section report. Stay within 800-1500 words per the analyze-brand skill.
- Do NOT regenerate the KB syntheses. They're done and reviewed.

---

## Reference links

- Plan canonical (en inglés): `/Users/federicoheinen/.claude/plans/mis-comentarios-donde-dice-clever-squid.md`
- Wireframe (Excalidraw export, v1.1): https://excalidraw.com/#json=vHiCkTUPaT3bQL8KSCrQE,Bea9rhvh4LP3HBE2u-ItJQ
- Professor's gist (the spec we're following): https://gist.github.com/phuryn/2cf923293ea5ed4c58b25dd6b3dd67d1
- Personal-OS root: `/Users/federicoheinen/Documents/Mis Documentos/Personal-OS/`
- Brand Positioning Analyst staging (Fede's KB raw materials, NOT used at runtime): `Personal-OS/Projects/Brand Positioning Analyst/Knowledge-base/`

---

**Last updated:** 2026-05-23, ~21:00 Madrid time. Pre-pause snapshot.
