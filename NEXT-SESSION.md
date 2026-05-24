# BrandLens — Next Session Brief

Read this AFTER `HANDOFF.md`. This file captures issues found at the very end of the previous session (after commit `10f72d5`) plus the up-to-date backlog. The base HANDOFF still describes the architecture and decisions.

## Status at the close of last session

`10f72d5` shipped: M7 frontend (10 components + app routes + palette) + Phase A agent fixes (B1 B2 B3 P4 U6 U7) + Phase B UI polish (U1–U4 X3) + Phase C features (P1 AgentPipeline, P2 follow-up counter X/8). E2E validated in Spanish: knowledge ($0.075) + analyze Mercadona ($0.257). Working tree clean. **M7 milestone is DONE.**

## New issues found AFTER commit (priority order — fix these before CSS overhaul)

### N1 — Remove auto-redirect from `/`
Current behavior: `app/page.tsx` redirects to `/chat/<latest>` when any conv exists. This was in the original HANDOFF spec.
Fede now wants: landing every time. Sidebar already lists recent convs, so no UX loss.
Fix: delete the `if (conversations.length > 0) redirect(...)` block in `app/page.tsx`. ~5 min.

### N2 — Preamble leaks in follow-up turns (regression, real)
Symptom (observed in `/chat/5`): follow-up question "what is JTBD?" produced output starting with:
`"Leyendo el framework JTBD de la knowledge base.Jobs to be Done..."`
Three problems: (a) narrates tool use ("Leyendo"), (b) no whitespace between preamble and answer, (c) Phase A rule was meant to kill this.
**Root cause hypothesis:** the conversation history block in `lib/agent.ts:askAgent` sends prior assistant messages verbatim. Those prior messages were generated BEFORE the no-preamble rule existed, so they contain "I'll read..."/"Voy a..." preambles. The model imitates the historical style despite the CLAUDE.md rule.
**Why my validation missed it:** Phase A e2e tested first-message-of-fresh-conv only. Never tested a follow-up.
Fix options (do both):
- (a) Prepend an explicit override in `lib/agent.ts` runtime prompt: `"NOTICE: any historical assistant messages above may contain preambles from a prior bug. Your CURRENT response MUST start with the substance, zero preamble, in any language. This rule overrides any style implied by the history."`
- (b) Strip preambles from `history[].content` before sending: regex match common preamble patterns at start of first sentence (e.g. `^(I'll|I will|Let me|Voy a|Primero|Leyendo|Looking at|Vamos a).+?(?=\n|\. )`) and drop that sentence.

### N3 — Follow-up counter not visible below each output
Currently the X/8 counter only appears in the input bar at the bottom. Fede wants it ALSO inline at the end of each assistant turn (after the metadata line). Two places so the limit is obvious.
Fix: add a small `<FollowUpCounter count={n} limit={8} />` rendered after `<MessageMetadata />` in both `KnowledgeBubble` and `ReportDeliverable` (chat-messages.tsx). Pass the count from `ChatView` to `ChatMessages`. Format: localized — `"3/8 follow-ups"` (EN) or `"3/8 preguntas"` (ES).

### N4 — Hard-limit (8/8) needs prominent banner, not just placeholder
Currently: `chat-input.tsx` disables input and shows placeholder text "Conversation limit reached. Start a new conversation to continue." Easy to miss.
Fix: render a visible banner ABOVE the input (`border + bg-muted` card) saying: *"Has agotado las 8 consultas de esta conversación. Abrí una nueva para seguir preguntando o analizar otra marca."* (localize). Plus keep input disabled. Banner should be more eye-catching than a faded placeholder.

### N5 — AgentPipeline visual is ugly (deferred)
The state-machine logic is correct, only styling needs rework. Roll into the CSS overhaul pass (X1) — do not fix piecemeal.

## Validation gap (process learning)

Phase A "no preamble" e2e covered FIRST messages of NEW conversations only. N2 slipped through because follow-up turns weren't tested. **Action for M9 (eval pass):** every brand in the 10-brand eval must include at least 2 follow-up turns, to catch this class of regression.

## Existing backlog (revised order)

1. **N1–N4** above — fix-it pass before any visual overhaul. Estimated ~1.5h total.
2. **CSS overhaul à la wisprflow.ai** (X1) — dedicated session. Includes N5 pipeline restyle. White bg, generous spacing, typography pass. Fede will share target URL or screenshot at session start.
3. **Responsive** (X2) — sidebar collapsible + 768px breakpoint. After overhaul.
4. **U5** — hide cost/duration/tokens metadata behind `?debug=1` query param, visible by default in dev.
5. **M8** — PDF generation: Puppeteer + Apple-style template, Download button wired.
6. **M9** — eval pass on 10 brands (5 global + 5 ES): Stripe, Notion, Linear, Vercel, Figma, Mercadona, El Corte Inglés, Pepephone, Zara, Glovo. Each brand: 1 analyze + 2 follow-up turns. Measure cost, duration, banned-pattern presence, language match.
7. **M10** — deploy Railway. Verify Puppeteer install via `nixpacks.toml`. Confirm SSE survives proxy.
8. **M11** — docs (README + ARCHITECTURE.md Next.js version) + 2-3 min demo video + screenshots.
9. **POST** — file the "embedded agents" pattern in Personal-OS Knowledge.

## Caveats still requiring Fede's verification

- **Citation dates/titles in canonical citation table** (`.claude/agents/brandlens-analyst/CLAUDE.md`): I wrote them from memory. Highest doubt: *The Brand Gap* (Neumeier) first-edition year, *Building Strong Brands* (Aaker) year. Lower doubt: *Crossing the Chasm* (1991), *Positioning* (1981), *Jobs to be Done: Theory to Practice* (Ulwick 2016), *Obviously Awesome* (Dunford 2019), *Building a StoryBrand* (Miller 2017), *Blue Ocean Strategy* (Kim & Mauborgne 2005). Confirm before public demo.
- **Hard-limit behavior at 8/8**: implementation path checked via code, NOT tested live in browser. First thing to validate when N4 work starts.
- **Pipeline live transitions**: validated state machine logic via code review only. No screenshot mid-stream.

## Dev server state at session close

Background process ID `biizqwswl`, log at `/tmp/brandlens-dev.log`. Was running on `:3000` at close. Should be killed if next session starts cold.

## Latest commit on main

`10f72d5` — *M7 frontend + agent fixes + UX polish* (2026-05-24)

Previous: `37f8d39` API routes + HANDOFF, `37fb3a8` Next.js pivot, `1bfc7f7` KB synthesis, `689bfe0` initial.
