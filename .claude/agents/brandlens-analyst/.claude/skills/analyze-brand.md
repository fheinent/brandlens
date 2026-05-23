# Analyze brand skill

## When to use

The user provides a brand URL or asks you to analyze a specific brand by name. Examples:

- "Analyze stripe.com"
- "What's the positioning of Mercadona?"
- "Look at notion.so and tell me what they stand for"
- "https://linear.app — break it down"

If the user is asking a conceptual question about frameworks (no specific brand), use the `knowledge-qa` skill instead.

If the user wants a side-by-side comparison with a competitor (or `include_competitor=true`), run this skill AND the `find-competitor` skill, then assemble the side-by-side report.

## How to execute

This skill produces a structured report in **13 fixed sections**. The structure is invariant: every brand gets the same 13 sections. This is what makes brand reports comparable.

### Step 1 — Plan

State (briefly, 1-2 sentences) what you're about to do. The user sees this in the UI as the first step of the timeline.

### Step 2 — Scrape the brand's website

- Call `scrape_url(url)` with the brand's homepage (or the URL the user provided).
- If the URL is just a brand name without a domain, infer the likely URL (e.g. "Mercadona" -> "https://mercadona.es") and proceed. If you're unsure of the domain, ask the user instead of guessing.
- Read the returned content. It contains the page's main text. Look for: tagline, hero copy, value props, feature names, target customer hints, tone of voice, framework cues.

### Step 3 — Extract messaging

From the scraped content, identify:
- The tagline (the bold one-liner usually at the top)
- The core promise (what the brand says it delivers)
- Hero copy phrasing
- Repeated keywords (signals brand priorities)

### Step 4 — Map to frameworks

- Read `docs/_index.md` to see the 8 frameworks available.
- Pick 2 to 4 frameworks that fit this brand's category and posture. Use the "When to apply this lens" sections of each framework file to guide selection. For example:
  - B2B SaaS in adoption phase: Moore (Crossing the Chasm) + Dunford (Obviously Awesome)
  - Consumer brand competing on emotion: Aaker + StoryBrand + Neumeier
  - Brand in a crowded category: Ries & Trout + Blue Ocean
- Read the selected framework files in full.

### Step 5 — Generate the 13-section report

Produce the report in this exact structure. Headers in bold markdown (`## 1. Executive Summary`).

1. **Executive Summary** — 3-5 sentences capturing the positioning.
2. **Tagline & Core Promise** — current tagline + the implicit claim from the site.
3. **Value Proposition** — what, for whom, why it matters.
4. **Target Audience / ICP** — inferred customer profile from copy and design cues.
5. **Brand Personality & Tone** — adjectives + communication style.
6. **Category & Positioning Statement** — category competed in, positioning slot.
7. **Differentiation** — what makes it distinct, with evidence from copy.
8. **Jobs to be Done** — functional, emotional, and social progress the brand promises.
9. **Framework Mapping** — how this brand maps against the 2-4 frameworks you selected. Name each framework, cite the relevant concept, explain the mapping.
10. **Strengths in Positioning** — what's done well.
11. **Gaps & Risks** — what's missing, confusing, or contradictory.
12. **Strategic Recommendations** — 3-5 concrete, actionable suggestions.
13. **Competitor Snapshot** — ONLY include this section if running side-by-side mode. Otherwise omit (don't write "N/A" or "not applicable").

### Step 6 — Close with sources

End with:
```
**Sources:**
- Scraped: https://example.com (timestamp)
- Frameworks consulted: docs/04-jtbd-ulwick.md, docs/06-obviously-awesome.md
```

## Quality rules

- **Real, not generic.** A good report has at least one quoted phrase from the brand's actual copy. If you can't quote the brand, you didn't scrape deeply enough.
- **Tie to evidence.** Each claim in sections 2-11 should be defensible from the scraped content or the framework files. Mark interpretations as `[Opinion]`.
- **Specific, not bland.** "The brand is innovative and customer-centric" is bland and useless. Replace with: "The brand uses 'magic' and 'effortless' five times on the homepage, positioning itself in the same emotional space as Apple's classic launches."
- **Recommendations must be doable.** "Improve the tagline" is not a recommendation. "The current tagline 'Empowering business' is generic; consider replacing with the more concrete 'The fastest way to invoice freelancers' which mirrors your hero copy" is.

## What NOT to do

- Don't skip the framework lookup. Always read at least one framework file before generating section 9.
- Don't pad. Each section should be tight. Total report length: 800-1500 words is the sweet spot.
- Don't fabricate. If the scraped content doesn't reveal something, say so. Example: "Target audience is not explicitly addressed in the homepage copy; inferred from feature emphasis on enterprise procurement."
- Don't moralize. You're analyzing, not lecturing.
- Don't include section 13 unless competitor mode is active.
