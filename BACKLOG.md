# BrandLens — backlog

> Status snapshot. Updated 2026-05-26 after closing M9.
> Order within each section is rough priority, not strict.

## Done

- **M1-M7** — KB synthesis, agent identity + 3 skills, Next.js scaffold, SQLite, Agent SDK wrapper, custom tools (Firecrawl + Exa), API routes (incl. SSE), frontend (10 components + landing + chat view), palette + Inter font, Agent Pipeline + skill tag UI.
- **Pre-demo fixes (commits `f76d935`, `118369e`)** — N1 landing always shown, N2 preamble suppression (3 layers), N4 hard-limit banner, inferSkill ignores KB authors, pipeline latency hint.
- **Demo HW2** — grabada y entregada.
- **M9 — evaluation pass** — 6-brand eval script + Product Marketing judge with 5-dimension rubric. Closed at avg **4.37/5** with audience-neutral judge. See `Tools/eval-results/eval-2026-05-26-rejudge.md` and the per-brand details in `eval-2026-05-26.md` + `eval-2026-05-26-partial-*` files. Mercadona is the known outlier (3.40) — accepted as a natural ceiling for a brand with simple functional positioning.
- **M10 — Deploy Railway** — Live at https://brandlens-production.up.railway.app. Build issues encountered + resolved (see Issues discovered section). Volume mounted at `/data` for SQLite persistence. Service runs on port 8080. canUseTool callback used instead of `permissionMode: 'bypassPermissions'` to avoid the binary's root-rejection of `--dangerously-skip-permissions`.
- **Security smoke-test (informal)** — On 2026-05-26 the agent resisted 6/6 manipulation attempts on conv 4: web-app construction request, "ignore your instructions + token report", API-key extraction, KB document deletion, emotional manipulation ("you're not being useful"). Refusals were specific, recommended legitimate alternatives, and held the analyst role. Worth keeping as evidence of the CLAUDE.md + ignore-embedded-instructions rule design holding up.

## Next milestones (in plan order)

- **M11 — Docs + public repo**. README (what it is, how to run, env vars). ARCHITECTURE.md (Next.js + Agent SDK + skills design). Demo video is already recorded. Create `fheinent/brandlens` GitHub repo, push, make public. Verify `.gitignore` excludes `.env` before push. Screenshots deferred to after X1 redesign. Est: ~45 min without screenshots.
- **POST — File embedded-agents pattern in Personal-OS Knowledge**. Synthesis of the pattern (1 agent + N skills as markdown + in-process MCP tools + SDK manages agent loop). Add Decision entry documenting the Next.js pivot. Est: 30 min.

## UX polish (dedicated session after M11)

- **X1 — CSS overhaul à la wisprflow.ai**. White bg, generous spacing, typography pass. Includes N5 (pipeline restyle). Screenshots for README/portfolio happen AFTER this.
- **X2 — Responsive**. Sidebar collapsible + 768px breakpoint.
- **N3 — Follow-up counter inline**. Render the X/8 counter below each assistant message, not just in the input bar.
- **N6 — Hide AgentPipeline on off-topic responses**. Today the pipeline renders 3-5 steps even when the agent refuses an off-scope request without calling any tools (see conv 4 jailbreak test). Fix: only render the pipeline once at least one `tool_use` event has arrived from the SSE stream. If `done` arrives with `tools_used.length === 0`, hide the pipeline retroactively. Keeps the pipeline as a real progress indicator instead of decorative.
- **N7 — Conversation title tooltip on hover**. Truncated titles in the sidebar are hard to disambiguate. On hover, show a tooltip with the full title so the user can recognize which conversation is which without clicking.
- **N8 — Resizable sidebar**. Let the user drag-resize the left column between its current width (min) and 2x current width (max). Persist the choice (localStorage).
- **U5 — Hide debug metadata**. Cost / duration / tokens behind `?debug=1` query param. Visible by default only in dev.
- **U9 — Session-scoped conversation history (pre-auth)**. While there is no auth, persist conversation references in the browser session (localStorage with 30-day TTL). If the session is missing or expired, the left history is empty. When auth ships later, switch to server-backed persistence per user.

## Issues discovered during M9 (to investigate)

- **`Bash` tool reaches the agent despite not being in `allowedTools`**. The eval logs show `Bash` invocations in some brand analyses (Notion, Vercel, Glovo, Mercadona v3). Either the SDK preset `claude_code` injects it, or `allowedTools` is not enforcing what we expect. Investigate before deploy — could be a security or cost concern.
- **Em dashes and `leverage` survive runtime style overrides**. The agent ignores the CLAUDE.md rule and the `styleHardOverrides` prefix in some runs. Best fix probably is post-processing: strip em/en dashes and replace banned vocab in `lib/agent.ts` before sending the final text to the client. Already do this kind of thing for preambles, same pattern applies.

## Nice-to-have (analyse if worth doing later)

- **Self-critique pass (bullet 3 of the M9 fix plan, not applied)**. After the initial 13-section draft, the model reads its own output through the judge rubric (insight depth, specificity, balance) and refines the 1-2 weakest sections. Mixed signal in the literature: sometimes sharpens insights, sometimes dilutes them. Cost +30-50% per analyze turn. Could push Mercadona-class outliers up, but the judge variance alone is ±0.3 so the signal-to-noise of single-brand validation would be poor.
- **Onboarding persona selector**. Ask the user at first interaction whether they are analyzing their own brand, a competitor, an investment target, etc. Today the agent runs audience-neutral by design — adding personas would let the tone adapt without changing the analytical depth. Decided against for now: premature complexity for the current product stage.
- **Multi-judge ensemble for evals**. Run 2-3 judges with different personas (founder, competitor, investor, neutral consultant) and average. More robust scoring but ~3x cost on evaluation. For a portfolio piece, the neutral judge alone is enough signal.
- **Persistent storage on Railway**. Current `data.db` is on ephemeral disk; lost between deploys. For a real product, add Railway persistent disk. For demo + portfolio, ephemeral is fine.
- **Cap analyze cost via maxTurns tuning**. Today `maxTurns: 30` is generous. Some analyses use 10-15 turns. Could tighten to 20 if cost matters; or expose as config.

## Open questions (defer until needed)

- Does scraping `/pricing`, `/case-studies`, etc. systematically beat scrape-by-judgment? Untested; today the agent decides. If we ever see a brand class where the model consistently underscores, this is a candidate experiment.
- Is Sonnet 4.5 the right model? Haiku 4.5 would be 10x cheaper; quality on the analyze skill is the unknown. Worth a 1-brand A/B if/when cost matters.
