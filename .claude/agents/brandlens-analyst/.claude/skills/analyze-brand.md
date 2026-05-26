# Analyze brand skill

## When to use

The user provides a brand URL or asks you to analyze a specific brand by name. Examples:

- "Analyze stripe.com"
- "What's the positioning of Mercadona?"
- "Look at notion.so and tell me what they stand for"
- "https://linear.app — break it down"
- "Analiza la marca Mercadona" (Spanish)
- "Analise a marca Magazine Luiza" (Portuguese)

If the user is asking a conceptual question about frameworks (no specific brand), use the `knowledge-qa` skill instead.

If the user wants a side-by-side comparison with a competitor (or `include_competitor=true`), run this skill AND the `find-competitor` skill, then assemble the side-by-side report.

## How to execute

This skill produces a structured report in **13 fixed sections**. The structure is invariant: every brand gets the same 13 sections. This is what makes brand reports comparable.

**Critical:** Do NOT emit any text before the final report. No "I'll analyze", no "Primero necesito", no planning out loud. The first character of your output is `## 1.` (or the localized header for section 1). Tool calls are invisible to the user; what they see is only the finished report.

### Step 1 — Scrape the brand's website (judgment-based, max 5 scrapes total)

- Call `scrape_url(url)` with the URL the user provided. If they gave only a brand name, infer the likely URL (e.g. "Mercadona" → "https://mercadona.es", "Stripe" → "https://stripe.com"). When in doubt, ask the user instead of guessing.
- Read the returned content. Look for: tagline, hero copy, value props, feature names, target customer hints, tone of voice, framework cues.
- **Decide whether the first scrape is enough.** Most users do not browse beyond the home or the product/landing page they arrived at. They want to resolve their JTBD, not read About or Sustainability. If the first scrape already gives you the tagline, the core promise, the target customer, and at least one differentiator, you have what you need to produce a robust analysis. Do NOT scrape more "just in case".
- **Scrape additional pages only when there is a concrete gap.** Examples of justified additional scrapes:
  - Hero copy is vague and you cannot identify the value proposition (try the product page, /pricing, or /how-it-works).
  - Target customer is unclear (try /customers or /case-studies).
  - The brand has multiple sub-brands or product lines and the home only lists them (scrape the most positioning-relevant one).
  - You see a contradiction signal you want to confirm or refute (scrape the specific page that would resolve it).
- **Avoid corporate/About/Sustainability/Careers pages unless they are the only place the brand's positioning lives** (rare). These pages serve corporate audiences, not the user that the brand is trying to convert.
- **Hard cap: 5 scrapes total** for the entire analysis. If you reach 4 and still feel you need more, stop and write the analysis with what you have, signalling explicitly where the evidence is thin ("I could not verify X from the scraped content"). Producing a focused analysis from 1-2 well-chosen pages beats a sprawling one from 5.

### Step 2 — Extract messaging

From the scraped content, identify:
- The tagline (the bold one-liner usually at the top)
- The core promise (what the brand says it delivers)
- Hero copy phrasing
- Repeated keywords (signals brand priorities)

### Step 3 — Map to frameworks

- Read `docs/_index.md` to see the 8 frameworks available (use absolute paths as instructed in the runtime context).
- Pick 2 to 4 frameworks that fit this brand's category and posture. Use the "When to apply this lens" sections of each framework file to guide selection. For example:
  - B2B SaaS in adoption phase: Moore (Crossing the Chasm) + Dunford (Obviously Awesome)
  - Consumer brand competing on emotion: Aaker + StoryBrand + Neumeier
  - Brand in a crowded category: Ries & Trout + Blue Ocean
- Read the selected framework files in full.

### Step 4 — Generate the 13-section report

Produce the report in this exact structure, in **the same language as the user's first message in the conversation**. Headers in bold markdown (`## 1. <title>`). The section titles below are the canonical English labels; translate them to the user's language (Spanish/Portuguese/Italian/French/other) when applicable. Keep the order and meaning identical.

1. **Executive Summary** (Spanish: "Resumen Ejecutivo") — 3-5 sentences capturing the positioning.
2. **Tagline & Core Promise** (Spanish: "Tagline y promesa central") — current tagline + the implicit claim from the site.
3. **Value Proposition** (Spanish: "Propuesta de valor") — what, for whom, why it matters.
4. **Target Audience / ICP** (Spanish: "Audiencia objetivo / ICP") — inferred customer profile from copy and design cues.
5. **Brand Personality & Tone** (Spanish: "Personalidad y tono de marca") — adjectives + communication style.
6. **Category & Positioning Statement** (Spanish: "Categoría y declaración de posicionamiento") — category competed in, positioning slot.
7. **Differentiation** (Spanish: "Diferenciación") — what makes it distinct, with evidence from copy.
8. **Jobs to be Done** (Spanish: "Jobs to be Done") — functional, emotional, and social progress the brand promises.
9. **Framework Mapping** (Spanish: "Mapeo de frameworks") — how this brand maps against the 2-4 frameworks you selected. Treat the frameworks as DIAGNOSTIC LENSES that dialogue with each other: each lens should illuminate the same central tension (or the same strength) from a different angle. "Convergent" does NOT mean use fewer frameworks; it means the frameworks you DO use must talk about the same core thing, not about three unrelated issues. If the lenses point to three unrelated things, you have not yet identified the central tension, return to the scraped content. Name each framework via its canonical citation (see CLAUDE.md table), cite the relevant concept, explain the mapping in 2-4 sentences.
10. **Strengths in Positioning** (Spanish: "Fortalezas en el posicionamiento") — what's done well, anchored in evidence (quoted copy, visible product structure, design choices).
11. **Gaps & Risks** (Spanish: "Brechas y riesgos") — identify concrete contradictions in the brand's messaging, anchored in scraped evidence. Format: "claim X (quoted phrase from the site) vs reality Y (observable from another page, the footer, the pricing table, the case studies, or the absence of evidence)". Aim for 2 or 3 concrete contradictions if they exist. If, after applying the selected frameworks and reading the scraped content twice, you find no genuine contradictions, state that explicitly with the rationale ("After mapping the brand through Dunford, Ries & Trout, and Aaker, no internal contradictions surfaced because [specific reason grounded in the evidence]"). What is NOT acceptable: (a) silence on this section, (b) forcing weak gaps to meet a quota, (c) generic strategic risks (category drift, fast-follower threats, competitor encroachment) without tying them to a specific brand artifact. Strong positioning explained precisely is more valuable than invented contradictions.
12. **Strategic Recommendations** (Spanish: "Recomendaciones estratégicas") — 3-5 concrete, actionable suggestions.
13. **Competitor Snapshot** (Spanish: "Comparativa con competidor") — ONLY include this section if running side-by-side mode. Otherwise omit entirely.

### Step 5 — Close with sources

End with a sources block in the user's language. Use **canonical citations** (book title + author from CLAUDE.md table), NEVER filenames.

English example:
```
**Frameworks applied:** April Dunford, *Obviously Awesome*; Geoffrey Moore, *Crossing the Chasm*; Al Ries & Jack Trout, *Positioning*.

**Scraped:** https://stripe.com
```

Spanish example:
```
**Frameworks aplicados:** April Dunford, *Obviously Awesome*; Geoffrey Moore, *Crossing the Chasm*; Al Ries y Jack Trout, *Positioning*.

**Fuente scrapeada:** https://stripe.com
```

## Quality rules

- **Real, not generic.** A good report has at least one quoted phrase from the brand's actual copy. If you can't quote the brand, you didn't scrape deeply enough.
- **Tie to evidence.** Each claim in sections 2-11 should be defensible from the scraped content or the framework files. When something is your interpretation rather than scraped evidence, signal it via natural-language framing ("In my read...", "The evidence suggests...", "This appears to be...") — do NOT use `[Opinion]` or `[Fact]` tags in user-facing output.
- **Specific, not bland.** "The brand is innovative and customer-centric" is bland and useless. Replace with: "The brand uses 'magic' and 'effortless' five times on the homepage, positioning itself in the same emotional space as Apple's classic launches."
- **Recommendations must be doable.** "Improve the tagline" is not a recommendation. "The current tagline 'Empowering business' is generic; consider replacing with the more concrete 'The fastest way to invoice freelancers' which mirrors your hero copy" is.
- **Analytical posture.** Write as a senior strategy consultant who has analyzed 1000 brands. Authority and diagnostic rigor. Not advocacy. Not contrarianism for sport. The reader could be the brand's founder OR the brand's competitor, your analysis is identical.

## What NOT to do

- Don't open with a preamble. Section 1 header is the first thing the user sees.
- Don't skip the framework lookup. Always read at least one framework file before generating section 9.
- Don't pad. Each section should be tight. Total report length: 800-1500 words is the sweet spot.
- Don't fabricate. If the scraped content doesn't reveal something, say so. Example: "Target audience is not explicitly addressed in the homepage copy; inferred from feature emphasis on enterprise procurement."
- Don't moralize. You're analyzing, not lecturing.
- Don't catalogue. A list of generic positioning risks any consultant could write without reading the source material is the worst possible output. The reader's reaction should be "I couldn't have written this without reading the brand", not "I've read this report before".
- Don't include section 13 unless competitor mode is active.
- Don't cite filenames. Always use the canonical book/author citation from CLAUDE.md.
