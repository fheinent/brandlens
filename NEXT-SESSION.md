# BrandLens — Next Session Brief

> Snapshot at end of 2026-05-26 session. Read this first when resuming. Read order: this file → `BACKLOG.md` for the full pending list → `ARCHITECTURE.md` if you need to re-load design context → `HANDOFF.md` only for historical scaffolding info (most of it is now superseded by README + ARCHITECTURE).

## Status at session close

The master plan (M0 → M11 + POST) is **done**. The product is deployed and the architecture is captured.

| Milestone | Status | Commit / artifact |
|---|---|---|
| M0 — PLANNING + KB synthesis (8 frameworks) | done | `1bfc7f7` |
| M1-M6 — Next.js pivot, scaffold, SQLite, Agent SDK wrapper, custom tools, API routes | done | `37fb3a8`, `37f8d39` |
| M7 — Frontend (10 components + palette + Agent Pipeline + skill tags) | done | `10f72d5` |
| Pre-demo fixes (N1 landing, N2 preamble suppression, N4 limit banner) | done | `f76d935` |
| inferSkill KB-author override + pipeline latency hint | done | `118369e` |
| Demo HW2 recorded + delivered | done | — |
| M9 — Evaluation pass, avg 4.37/5 with audience-neutral judge | done | `382cffb`, `0e9cd49` |
| M10 — Railway deploy (live + volume + canUseTool fix) | done | `6c33354`, `5b421c4`, `8ff8a83`, `38d6669` |
| M11 — README + ARCHITECTURE + public repo | done | `3a63950` |
| POST — Decision entry + reusable playbook in Personal-OS | done | Personal-OS commit `44a6cd5` |

**Live URL:** https://brandlens-production.up.railway.app
**Public repo:** https://github.com/fheinent/brandlens
**Last commit on main:** `3a63950`
**Working tree:** clean.

## What to do next (in priority order)

### 1. X1 — CSS overhaul à la wisprflow.ai (dedicated session)

This is the next single biggest UX gap and the one Fede flagged earliest. The functional product is solid; the visual layer is acceptable but not portfolio-grade. Scope:

- Target reference: Fede will share a URL or screenshot of wisprflow.ai or similar at session start. Likely directions from prior conversation: white background, generous whitespace, refined typography, lighter shadows, more breathing room.
- Bundles N5 (AgentPipeline visual restyle) inside this pass. The pipeline state machine is correct; only styling needs rework.
- After X1 lands, take screenshots for the README (the M11 docs ship without them today because we agreed it would be wasted work pre-overhaul).

Files most affected: `app/globals.css` (palette tokens), `components/agent-pipeline.tsx`, `components/sidebar.tsx`, `components/chat-input.tsx`, `components/chat-messages.tsx`, `components/report-card.tsx`. The shadcn primitives in `components/ui/` should be left alone; tweaks go through Tailwind utility classes and globals.

Estimated: a full session.

### 2. After X1, in roughly this order

- **X2 — Responsive**: sidebar collapsible + 768 px breakpoint. ~30 min.
- **N6 — Hide AgentPipeline on off-topic responses**: only render once at least one `tool_use` event has arrived. If `done` arrives with `tools_used.length === 0`, hide the pipeline retroactively. Validated against conv 4 jailbreak test (6 off-scope messages, 0 tool calls each, all showed misleading pipeline).
- **N3 — Follow-up counter inline**: render the X/8 counter below each assistant message, not just in the input bar.
- **N7 — Conversation title tooltip on hover**: truncated titles in the sidebar are hard to disambiguate.
- **N8 — Resizable sidebar**: drag-resize between current width and 2x. Persist in localStorage.
- **U5 — Hide debug metadata** (`?debug=1` query param).
- **U9 — Session-scoped conversation history** (30-day TTL in localStorage) until auth ships.
- **M8 — PDF generation** (Puppeteer + Download button). Requires `nixpacks.toml` Chromium config; currently `PUPPETEER_SKIP_DOWNLOAD=true` on Railway. Re-enable when implementing.
- Screenshots for README (post-X1).

Full ordered list with notes in `BACKLOG.md`.

## Open issues to investigate (not blocking)

- **`Bash` tool reaches the agent despite not being in `allowedTools`**. Observed in M9 eval runs (Notion, Vercel, Glovo, Mercadona v3). Either the SDK preset `claude_code` injects it, or `allowedTools` is not a hard filter. Could be a security or cost concern at scale. Investigate before any commercial use.
- **Em dashes and `leverage` survive runtime style overrides**. 1-3 brands out of 6 leaked them in v2 + v3 evals. Best fix: post-processing in `lib/agent.ts` to strip em/en dashes and substitute banned vocab before sending text to the client. Same pattern we used for preamble suppression. Cosmetic, not urgent.
- **`inferSkill()` mis-tags "analizar" as analyze mode** even when the intent is theoretical (e.g. "Cuál es la diferencia entre los frameworks que usas para analizar el posicionamiento?"). Fede saw the ANALYZE tag flash on a conceptual question. The skill correction in the conversation works; only the sidebar tag was wrong. Lower priority than the timeline issue.

## Caveats requiring Fede verification (carried from earlier, still open)

- **Citation dates/titles** in `.claude/agents/brandlens-analyst/CLAUDE.md`. Highest doubt: *The Brand Gap* (Neumeier) first-edition year, *Building Strong Brands* (Aaker) year. Lower doubt on Crossing the Chasm, Positioning, JTBD, Obviously Awesome, StoryBrand, Blue Ocean Strategy. Worth a 5-minute pass before posting the repo to LinkedIn.

## Quick start when you resume

```bash
cd "/Users/federicoheinen/Documents/Mis Documentos/Proyectos/brandlens"
git status                                      # should be clean on main at 3a63950
npm run dev                                     # http://localhost:3000
# or hit the live URL: https://brandlens-production.up.railway.app
```

Useful refs:
- `BACKLOG.md` — full pending list (X1, X2, N3, N6, N7, N8, U5, U9, M8) + nice-to-haves + open questions.
- `ARCHITECTURE.md` — current design, decision log, deploy gotchas, evaluation methodology.
- `README.md` — public-facing surface (also visible at github.com/fheinent/brandlens).
- `Tools/eval-results/` — all eval markdown + JSON reports. Latest: `eval-2026-05-26-rejudge.md`.
- Personal-OS pointers: `Knowledge/AI best practices/embedded-agents-pattern.md` (reusable playbook), `Decisions/2026-05-26-brandlens-embedded-agents-architecture.md` (decision record), `Projects/Brand Positioning Analyst/PROJECT-CHRONICLE.md` (project postmortem).

## Things NOT to do

- Do NOT screenshot the current UI for the README. We deferred this on purpose until after X1. Doing it now wastes the work.
- Do NOT change the agent persona ("audience-neutral McKinsey 20 years"). The M9 eval validated it; changing it requires another full eval cycle.
- Do NOT add Puppeteer-based PDF generation without first writing a `nixpacks.toml` that installs Chromium and re-enabling the download (set `PUPPETEER_SKIP_DOWNLOAD=false`). Otherwise the Railway deploy will break.
- Do NOT push to main without running `npx tsc --noEmit` first. Railway autodeploys when `railway up` is invoked; broken type errors waste a deploy cycle.
- Do NOT remove the `BACKLOG.md`'s "open questions" without confirming with Fede. Some of those (Bash filter, em dash survival) are real and may become actionable later.

## Dev environment state at session close

- Dev server: not running. Port 3000 free.
- Railway service: `● Online`, single replica, volume `brandlens-volume` mounted at `/data`, ~49 MB / 500 MB used.
- Local working tree: clean. Last commit on main is `3a63950`.
- GitHub `gh` CLI: authenticated as `fheinent` (post `chown -R federicoheinen:staff ~/.config` fix; remember if it breaks again).
- Railway CLI: authenticated; project `brandlens` linked.
