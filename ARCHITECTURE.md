# BrandLens — Architecture

## Overview

BrandLens embeds three coordinated AI agents in a chat UI. Each user message is classified by a router and dispatched to the appropriate skill.

## Agents

### KNOWLEDGE
RAG-light over a curated knowledge base of brand positioning literature (Ries & Trout, Aaker, Christensen, Kim & Mauborgne, Miller, Dunford, Trout & Rivkin).

### RESEARCH
Multi-step analysis of a single brand URL:
1. Plan
2. Scrape (httpx + Firecrawl fallback)
3. Extract messaging
4. Map to frameworks (uses KNOWLEDGE base)
5. Generate report (13 fixed sections)

### COMPETITOR FINDER
Opt-in. Given a brand, performs web search via Exa, reasons about the most positioning-relevant competitor, then triggers a second RESEARCH on that competitor for side-by-side comparison.

## Router

Single Claude Haiku call classifies each input as `KNOWLEDGE` or `RESEARCH`.

## Persistence

SQLite. Tables: `conversations`, `messages`, `reports`, `analysis_cache` (24h TTL).

## Report Structure (13 sections)

1. Executive Summary
2. Tagline & Core Promise
3. Value Proposition
4. Target Audience / ICP
5. Brand Personality & Tone
6. Category & Positioning Statement
7. Differentiation
8. Jobs to be Done
9. Framework Mapping
10. Strengths in Positioning
11. Gaps & Risks
12. Strategic Recommendations
13. Competitor Snapshot (side-by-side mode only)

## Data flow

```
user input
    |
    v
Router (Haiku) --> KNOWLEDGE (Sonnet + KB) --> markdown answer
    |
    +--> RESEARCH (Sonnet, 5 steps) --> report (13 sections)
              |
              +--> [opt-in] COMPETITOR FINDER (Exa + Sonnet) --> competitor URL
                          |
                          v
                    RESEARCH (competitor URL) --> side-by-side
```

## File layout

| Path | Purpose |
|---|---|
| `main.py` | FastAPI entry, routes, lifespan |
| `router.py` | Haiku classifier |
| `agents/knowledge.py` | RAG over `kb/` |
| `agents/research.py` | Multi-step brand analysis |
| `agents/competitor.py` | Exa search + competitor reasoning |
| `db.py` | SQLite schema + CRUD |
| `scraper.py` | httpx + Firecrawl fallback |
| `pdf_renderer.py` | weasyprint pipeline |
| `email_sender.py` | smtplib wrapper (local only) |
| `kb/*.md` | Knowledge base files |
| `static/` | Single-page UI assets |
| `templates/report.html` | PDF template (Apple-style CSS) |
| `tests/` | pytest suites |
