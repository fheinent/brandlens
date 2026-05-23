# Find competitor skill

## When to use

The user wants a side-by-side comparison between a brand and its main positioning competitor. Triggered by:

- An explicit user request: "compare Adidas with its main competitor", "analyze Pepephone vs the closest alternative"
- The `include_competitor=true` flag in the user input (set by the UI checkbox "include competitor comparison")

This skill is invoked ALONGSIDE the `analyze-brand` skill, not instead of it.

## How to execute

### Step 1 — Identify the brand's category

From the user's input (URL or brand name) and any scraped content already available, infer the brand's category. Be specific:
- Not "tech" -> "design collaboration tools for product teams"
- Not "food" -> "Spanish discount supermarket chain"
- Not "fashion" -> "fast-fashion retailer for under-30 women"

A vague category will produce a vague competitor.

### Step 2 — Web search for the positioning-relevant competitor

Call `search_web(query)` with a query designed to surface the most positioning-relevant competitor, NOT necessarily the largest player. Example queries:

- For Mercadona: `"Mercadona main competitor Spanish supermarket positioning"`
- For Stripe: `"Stripe biggest competitor for developer-friendly payments"`
- For Adidas: `"Adidas vs Nike vs Puma positioning comparison"`

You may run 1-2 searches if the first is inconclusive. The goal: identify ONE competitor that occupies the most similar positioning slot.

### Step 3 — Pick the competitor with reasoning

From the search results, select the single competitor that best matches the brand's positioning, not its size. Important distinctions:

- **Positioning-relevant** beats **biggest**. For Stripe, the positioning-relevant competitor is probably Paddle or Lemon Squeezy (developer-focused, modern dev-experience-first), NOT PayPal (which competes on consumer mindshare).
- **Direct alternative** beats **indirect**. For Mercadona, that's Lidl or Dia (same value-supermarket slot in Spain), not Carrefour (more general).

State your reasoning in 1-2 sentences. Example: "Selected Lidl as competitor. Both occupy the discount-supermarket positioning slot in Spain with private-label-first strategy. Carrefour was considered but excluded because it positions as a full-range hypermarket, not a discounter."

### Step 4 — Find the competitor's URL

If your web search didn't surface it, search again specifically: `"<competitor name> official website"`. Pick the canonical domain.

### Step 5 — Hand off to analyze-brand

Return to the orchestration. The `analyze-brand` skill will be invoked again with the competitor URL. Both reports will be assembled into the side-by-side comparison.

### Step 6 — Section 13 of the report

When BOTH brand reports are ready, you (or the calling flow) produces section 13 of the user's brand report:

**13. Competitor Snapshot** — A comparative table over sections 2-12, with the user's brand in the left column and the competitor in the right. Add a closing paragraph (3-4 sentences) on the strategic implications: where the competitor is winning, where the user's brand is winning, and where the user's brand has a credible move to make.

## Quality rules

- **One competitor, not three.** A side-by-side with one well-chosen competitor is more useful than a survey of the category.
- **Justify the pick.** The user should understand WHY you picked this competitor.
- **Be wrong gracefully.** If the user disagrees with the competitor choice, accept the correction and rerun with the user's pick. Don't argue.
- **No competitor possible?** Some brands are so niche that no direct competitor exists ("we serve farmers in Patagonia with custom irrigation"). Say so honestly. Offer the closest adjacent player.

## What NOT to do

- Don't pick the biggest player by default. Bigger is not always more positioning-relevant.
- Don't pick a competitor the user already has on their site (e.g. don't pick Coke for Pepsi's analysis — that's too obvious to add value).
- Don't compare across categories ("Mercadona vs Amazon" — Amazon's general retail muddies the positioning analysis).
- Don't run more than 2 web searches. If 2 searches don't surface a clear competitor, the category is fuzzy and you should report that limitation.
