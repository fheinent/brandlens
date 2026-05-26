# BrandLens

> A web app with one embedded agent that analyzes brand positioning.
> Live: **https://brandlens-production.up.railway.app**

Ask conceptual questions about positioning frameworks (Ries & Trout, Aaker, Dunford, Ulwick, Moore, Miller, Neumeier, Blue Ocean), or paste a brand URL and get a 13-section positioning report grounded in the scraped site and the canonical literature.

Built as Homework 2 of an AI Products course. Stack and pattern intentionally minimal: one agent, a markdown knowledge base, three skills, in-process MCP tools. No orchestration framework.

## Quick start

```bash
git clone <this repo>
cd brandlens
npm install
cp .env.example .env
# fill in: ANTHROPIC_API_KEY, FIRECRAWL_API_KEY, EXA_API_KEY
npm run dev
# open http://localhost:3000
```

Required environment variables:

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Used by `@anthropic-ai/claude-agent-sdk` to call Claude Sonnet 4.5. |
| `FIRECRAWL_API_KEY` | Web scraping for brand sites (via `@mendable/firecrawl-js`). |
| `EXA_API_KEY` | Semantic web search for finding competitors and external context. |
| `BRANDLENS_ENV` | `production` on Railway, `development` locally. Controls placeholder UX for the email-share feature. |
| `DATABASE_PATH` | Optional. In production points to a mounted volume (e.g. `/data/brandlens.db`). Falls back to `cwd/data.db`. |

## Stack

- **Frontend:** Next.js 15 (App Router, Turbopack), React 19, Tailwind v4, shadcn/ui, react-markdown.
- **Agent runtime:** `@anthropic-ai/claude-agent-sdk` (calls Claude Sonnet 4.5 internally).
- **Knowledge base:** 8 framework synthesis files in `.claude/agents/brandlens-analyst/docs/`, loaded on demand via the `Read` tool.
- **Scraping:** Firecrawl (handles JS-heavy and bot-blocked sites). Exa for semantic web search.
- **Persistence:** SQLite via `better-sqlite3` (WAL mode). Stores conversations, messages, reports, and a 24h URL → report cache.
- **Streaming:** SSE from the API route to the browser. The frontend buffers text blocks and renders a live agent pipeline of phases (Plan → Read KB → Render).

## Project structure

```
brandlens/
├── app/                         Next.js routes
│   ├── page.tsx                 landing
│   ├── chat/[id]/               conversation view
│   └── api/                     REST + SSE endpoints
├── components/                  React UI (chat-view, sidebar, agent-pipeline, etc.)
├── lib/
│   ├── agent.ts                 askAgent() generator: wraps SDK query() + custom tools
│   └── db.ts                    SQLite layer with lazy init via getDb()
├── .claude/agents/brandlens-analyst/
│   ├── CLAUDE.md                agent identity, rules, persona, banned vocab
│   ├── .claude/skills/          3 skills: knowledge-qa, analyze-brand, find-competitor
│   └── docs/                    8 positioning framework synthesis files (KB)
├── Tools/
│   ├── run-eval.ts              evaluation script (6 brands, 5-dim judge)
│   ├── rejudge.ts               re-evaluate stored reports with a new judge persona
│   └── eval-results/            timestamped eval outputs (markdown + JSON)
├── BACKLOG.md                   pending work, nice-to-haves, open questions
└── ARCHITECTURE.md              design choices and rationale
```

## What the agent does

Three modes, picked automatically based on the user's input (`inferSkill()` in `lib/agent.ts`):

1. **Knowledge mode** — conceptual questions about positioning frameworks. The agent reads the relevant files from `docs/` and answers grounded in canonical citations.
2. **Brand analysis mode** — the user provides a URL or a brand name. The agent scrapes the site (1-5 pages, judgment-based) and produces a 12-13 section structured report.
3. **Competitor comparison mode** — opt-in via checkbox. The agent finds the most positioning-relevant competitor via web search and produces a side-by-side comparison.

A single `query()` call from the SDK per turn handles each. No orchestration framework, no router agent. The agent itself picks which skill applies and which tools to call.

## Evaluation

`Tools/run-eval.ts` runs each brand through 1 analyze + 2 follow-up turns, captures mechanical metrics (preamble presence, em dashes, banned vocab, language match, section count, cost, duration, tools used), and then passes the analyze report to a Product Marketing judge agent with a 5-dimension rubric: insight depth, framework grounding, specificity, analytical value, honesty and balance.

Latest run on 2026-05-26: **avg 4.37/5 across 6 brands** (Stripe, Notion, Vercel, Mercadona, Pepephone, Glovo). Detailed reports and judge raws in `Tools/eval-results/`.

The methodology and the journey from avg 3.50 to 4.37 is documented in `ARCHITECTURE.md`.

## License

Portfolio and coursework project. No license file shipped. Reach out before reusing substantively.

## Acknowledgments

- Agent runtime built on `@anthropic-ai/claude-agent-sdk` (Claude Code under the hood).
- KB synthesis covers eight positioning books (Ries & Trout, Aaker, Kim & Mauborgne, Ulwick, Miller, Dunford, Neumeier, Moore). See the canonical citation table in `.claude/agents/brandlens-analyst/CLAUDE.md`.
- Homework spec inspired by the Knowledge Chatbot example by [phuryn](https://gist.github.com/phuryn/2cf923293ea5ed4c58b25dd6b3dd67d1).
