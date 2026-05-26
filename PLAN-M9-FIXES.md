# M9 fixes plan — execute via scheduled agent

> Triggered after eval-2026-05-25 surfaced an avg judge score of 3.50/5 with consistent
> feedback that the agent restates the brand's narrative without interrogating
> contradictions. Posture pivot: senior strategy consultant (McKinsey/BCG-equivalent),
> 20 years experience, audience-neutral. Same depth whether the reader is the founder,
> a competitor's strategist, an investor, or a consultant.

## Read first

- `eval-2026-05-25.md` + `eval-2026-05-25.json` in `Tools/eval-results/` — baseline.
- `HANDOFF.md`, `NEXT-SESSION.md` — project context.
- `.claude/agents/brandlens-analyst/CLAUDE.md` — agent identity (you will edit this).
- `.claude/agents/brandlens-analyst/.claude/skills/analyze-brand.md` — analyze skill (you will edit this).
- `lib/agent.ts` — runtime prompt assembly (you will edit this).
- `Tools/run-eval.ts` — eval script (you will edit the section counter).

## Constraints

- Working tree starts clean. Make changes, then a SINGLE commit at the end.
- DO NOT push (repo has no remote).
- DO NOT change architecture (no caching the KB, no separate router, no new MCP servers).
- DO NOT touch the 13-section structure or the conditional section 13.
- All UI/copy stays English where it was English. No new translations.
- Total budget for re-run: ~$3-5. If the script throws, abort and write a STATUS.md.

## Fix 1 — Agent CLAUDE.md persona + banned vocab

Open `.claude/agents/brandlens-analyst/CLAUDE.md`.

In the **Identity** section (top), append:
> You are modeled on a senior brand positioning strategist (McKinsey/BCG-equivalent),
> 20 years of experience. Your client may be the brand's founder, a competitor's
> strategist, an investor, or an external consultant. Your analysis is identical
> for all of them. What changes is who reads it, not what you write. Posture:
> authority and diagnostic rigor. Not advocacy. Not contrarianism for sport.

In the **Rules** section, add a new bullet near the "No emojis" line:
> **Banned vocab.** Do NOT use these words even if they fit: delve, leverage, robust,
> harness, seamless, tapestry, pivotal, crucial, unlock. Find a more precise alternative.

## Fix 2 — analyze-brand skill: contradictions + convergent frameworks

Open `.claude/agents/brandlens-analyst/.claude/skills/analyze-brand.md`.

In the section that describes the 13-section report (Step 4), strengthen the guidance
for two sections:

**Gaps & Friction (typically section 4):** add a paragraph stating
> This section MUST identify at least 2 CONCRETE contradictions in the brand's messaging,
> anchored in scraped evidence. Format: "claim X (quoted from the site) vs reality Y
> (observable from another page, the footer, the pricing table, the case studies, or
> the absence of evidence)". Generic strategic risks (category drift, fast-follower,
> competitor encroachment) are only allowed when tied to a specific brand artifact.
> Vague risk-listing without grounding is the lowest-value output we can produce.

**Frameworks Applied (typically section 9):** add a paragraph stating
> Use 2-3 frameworks as CONVERGENT lenses on the central vulnerability identified in
> the Gaps & Friction section. Each lens should illuminate the SAME issue from a
> different angle, not be a sequential tour through unrelated frameworks. If the
> three frameworks point to three different things, you haven't found the central
> tension yet — go back to the scraped content.

In **Quality rules** (near the bottom), append:
> Analytical posture: authority + diagnostic rigor, modeled on a senior strategy
> consultant who has seen 1000 brands. Not advocacy. Not contrarianism for sport.
> If the brand's positioning is strong, say it precisely and explain why. If it is
> weak, ground the critique in scraped evidence, not in generic "they should..."
> recommendations.

## Fix 3 — Runtime style override in lib/agent.ts

Open `lib/agent.ts`. Locate the section that assembles `fullPrompt` (around the
`noPreambleOverride` block).

Add a new constant always applied (not conditional on history):

```ts
const styleHardOverrides =
  "\n\n[STYLE HARD OVERRIDES — non-negotiable]\n- No em dashes (—) or en dashes (–) anywhere. Use commas, colons, parentheses.\n- Banned vocab (find another word): delve, leverage, robust, harness, seamless, tapestry, pivotal, crucial, unlock.";
```

Append `styleHardOverrides` to BOTH branches of the `fullPrompt` ternary (with and
without history), at the very end of the prompt for maximum saliency.

Type-check with `npx tsc --noEmit` after editing.

## Fix 4 — Eval script section counter

Open `Tools/run-eval.ts`.

Change this line in `mechanicalMetrics`:
```ts
const sectionCount = (text.match(/^## /gm) ?? []).length;
```
To:
```ts
const sectionCount = (text.match(/^##\s+\d+\.\s/gm) ?? []).length;
```

This counts only numbered sections (1.-13.), ignoring footer headers like
`## Source` or `## Frameworks applied`.

Also update the `expected_13_sections` logic: 12 sections without competitor is
CORRECT per the skill (section 13 is conditional). Change the field name and
expectation to be honest about the threshold:

In `mechanicalMetrics`, replace `expected_13_sections` and `sections_complete` with:
```ts
const expectedMinSections = expect13 ? 12 : 0;
return {
  ...,
  section_count: sectionCount,
  expected_min_sections: expectedMinSections,
  sections_complete: sectionCount >= expectedMinSections,
};
```

(Section 13 = Competitor Snapshot is conditional, so 12 is the minimum for analyze
mode without competitor flag.)

Update `renderReport` to use the new field names in the Summary table column "Sec"
(rename from "13Sec"). Show `✓ (N)` when >=12, `❌ (N)` when <12.

## Fix 5 — Re-run eval

After fixes 1-4 type-check clean:

```bash
cd "/Users/federicoheinen/Documents/Mis Documentos/Proyectos/brandlens"
npx tsx Tools/run-eval.ts > /tmp/brandlens-eval-v2.log 2>&1
```

Expected wall-clock: 25-35 min. Expected cost: $2.5-4.

When the script finishes, the new files will be at:
- `Tools/eval-results/eval-YYYY-MM-DD.md` (will overwrite or append `-v2` if same date)
- `Tools/eval-results/eval-YYYY-MM-DD.json`

If today's eval-2026-05-25.md is about to be overwritten, RENAME the new output to
`eval-2026-05-25-v2.md` and `.json-v2` before checking results. Edit the script's
output paths or rename post-run, your choice.

## Fix 6 — Delta report

After v2 finishes, write `Tools/eval-results/eval-2026-05-25-delta.md` with:

1. Side-by-side judge averages table (v1 vs v2 per brand and per dimension).
2. Mechanical failures: did em dashes go to 0? did banned vocab go to 0?
3. Hypothesis check:
   - Avg total: did it reach 3.80? Actual delta?
   - INSIGHT_DEPTH: did it reach 3.5? Actual delta?
   - HONESTY: did it reach 3.5? Actual delta?
   - Specificity should stay ~4. If it dropped, regression — flag it.
4. Three brands with biggest delta (positive or negative), with a 2-sentence
   judge-overall comparison.
5. Verdict: "fix works" / "fix partial" / "fix didn't help, signal is judge-persona".

## Fix 7 — Commit

Single commit, message:
> M9 fixes: McKinsey persona + concrete contradictions + style hard overrides
>
> Pivot agent posture to senior brand positioning consultant (McKinsey/BCG-
> equivalent), audience-neutral. Force concrete contradiction-finding in Gaps &
> Friction section. Force convergent framework application. Banned vocab list +
> em-dash runtime override. Eval script counter ignores footer headers.
>
> Validated by re-running the M9 eval; see eval-2026-05-25-delta.md.

Files included:
- `.claude/agents/brandlens-analyst/CLAUDE.md`
- `.claude/agents/brandlens-analyst/.claude/skills/analyze-brand.md`
- `lib/agent.ts`
- `Tools/run-eval.ts`
- `Tools/eval-results/eval-2026-05-25-v2.md`
- `Tools/eval-results/eval-2026-05-25-v2.json`
- `Tools/eval-results/eval-2026-05-25-delta.md`

Do NOT push. Repo has no remote.

## If things go wrong

- If `tsc --noEmit` errors: STOP, write what failed to `STATUS.md`, do not run eval.
- If the eval script crashes mid-run (e.g. Anthropic 429 / Firecrawl down): write
  what you have so far to a partial JSON, write `STATUS.md` describing the failure
  state, do NOT commit broken state.
- If the delta is negative (v2 worse than v1): commit anyway with a delta report
  that says "regression" and a hypothesis. Fede will decide next session.
