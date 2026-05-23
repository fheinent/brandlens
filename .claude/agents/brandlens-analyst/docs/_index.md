# BrandLens Knowledge Base — Index

This KB powers the KNOWLEDGE agent (RAG-light) and feeds context to the RESEARCH agent for framework mapping.

Each file is a synthesis of a canonical brand positioning framework, written for AI agent consumption: operational, with explicit "when to apply" triggers and diagnostic questions.

---

## Frameworks

| # | Framework | Author | When to apply |
|---|---|---|---|
| 01 | [Positioning: The Battle for Your Mind](./01-positioning-ries-trout.md) | Ries & Trout (1981) | Mind-share dynamics, category leadership, first-mover/second-mover dynamics, line-extension critique |
| 02 | [Aaker on Brand Vision & Identity](./02-aaker.md) | David Aaker | Brand identity depth, brand essence, brand personality, points of parity vs difference, brand relevance |
| 03 | [Blue Ocean Strategy](./03-blue-ocean.md) | Kim & Mauborgne (2005) | Market space creation, value innovation, escaping commoditized categories |
| 04 | [Jobs to be Done (Outcome-Driven Innovation)](./04-jtbd-ulwick.md) | Anthony Ulwick | Customer's underlying job, functional/emotional/social outcomes, opportunity scoring |
| 05 | [Building a StoryBrand (SB7)](./05-storybrand-miller.md) | Donald Miller (2017) | Messaging clarity, customer-as-hero framing, narrative structure, CTA effectiveness |
| 06 | [Obviously Awesome](./06-obviously-awesome.md) | April Dunford (2019) | B2B SaaS positioning, category design, competitive alternatives analysis |
| 07 | [The Brand Gap](./07-brand-gap.md) | Marty Neumeier | Visual identity, design-led differentiation, charismatic brands, "gut feeling" assessment |
| 08 | [Crossing the Chasm](./08-crossing-chasm.md) | Geoffrey Moore (1991) | Tech adoption lifecycle, beachhead segments, B2B tech/SaaS positioning across adoption stages |

---

## How the agent uses these

- **KNOWLEDGE agent**: when the user asks a conceptual question ("what is JTBD?"), the agent loads the relevant file(s) into context and answers using only that material.
- **RESEARCH agent**: during the "Map to frameworks" step of brand analysis, the agent loads ALL files into context and selects the 2-4 most applicable frameworks for the brand being analyzed. The "When to apply" rows above plus each file's `When to apply this lens` section drive that selection.

---

## Notes on sources

- All syntheses derive from real, named primary sources (books, author blogs, or transcripts). No invented frameworks, no hallucinated authors.
- Where a synthesis adds an example beyond what the source explicitly cites, it is marked with `[NYT*]` for "Not in the source — added from general knowledge."
- Where claims are author opinion vs verifiable fact, they are marked `[Fact]` or `[Opinion]` per the project's epistemic honesty rules.
- File `03-blue-ocean.md` is the reference template; the other 7 follow its structure.
