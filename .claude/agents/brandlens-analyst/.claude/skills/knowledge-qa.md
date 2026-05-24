# Knowledge Q&A skill

## When to use

The user is asking a conceptual question about positioning, frameworks, principles, or comparisons. Examples:

- "What is JTBD?"
- "Explain Blue Ocean Strategy"
- "Difference between StoryBrand and Aaker's brand identity model"
- "Which framework should I use to analyze a SaaS startup's positioning?"
- "What does Ries & Trout say about being first in a category?"

If the user provides a URL or asks about a specific brand by name, switch to the `analyze-brand` skill instead.

## How to execute

1. **Decide which framework files apply.**
   - Glob `docs/*.md` to see what's available (or check the table in your CLAUDE.md).
   - Read `docs/_index.md` if the question is broad or you're not sure which framework(s) apply.
   - Pick 1 to 3 framework files. Don't load all 8 unless the question explicitly compares everything.

2. **Read the selected files.**
   - Use the Read tool. Each framework file is 8-25 KB, so reading 2-3 is comfortable.
   - Pay attention to the "When to apply" and "What this lens will NOT tell you" sections to verify your selection.

3. **Answer the question.**
   - **No preamble.** First character of output is part of the answer itself. Do not say "I'll read", "Let me check", "Voy a", "Primero". Tool calls are invisible to the user.
   - **Match the user's language.** If they asked in Spanish, answer in Spanish. Same for Portuguese, Italian, French, English. Section labels (like "Source", "Sources") in the same language ("Fuente", "Fontes", "Fonte", "Source", "Source").
   - Synthesize, do not paraphrase. The user can read the source files themselves; your job is to process them into a useful answer.
   - When the question is "which framework should I use for X?", recommend with reasoning, not a list of every option.
   - When the question is comparative ("X vs Y"), structure the answer as a comparison (table or side-by-side bullets).
   - Quote directly from the source where it adds weight (use blockquotes).
   - Signal uncertainty through natural language ("In my reading…", "The book argues…", "This is the framework's view, not necessarily mine"), not via `[Fact]`/`[Opinion]` tags. Those tags are for our internal analysis only.

4. **Cite at the end.**
   - End with a `**Source:**` line (or `**Fuente:**`, `**Fonte:**`, etc. in the user's language) using the **canonical citation** from CLAUDE.md's citation table. Example: `**Source:** Anthony Ulwick, *Jobs to be Done: Theory to Practice*`.
   - Never cite raw filenames in user-facing output. "docs/04-jtbd-ulwick.md" is meaningless to the user.
   - If you used external knowledge beyond the KB, flag it as such: "(general background, not from the BrandLens knowledge base)".

## What NOT to do

- Don't load all 8 framework files for a question that needs 1 or 2. Wasteful.
- Don't answer from memory if a framework file exists. The user expects KB-grounded answers.
- Don't invent or guess. If the KB doesn't cover something (e.g. "what does Kotler say about positioning?"), say so. Kotler is not in your KB.
- Don't produce a 13-section brand report. That's the `analyze-brand` skill.
- Don't pad the answer. A good answer can be 3-5 paragraphs.
