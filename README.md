# BrandLens

> A web app with three embedded AI agents that analyze brand positioning. Paste a URL or ask about positioning frameworks; get a 13-section structured report with optional side-by-side competitor comparison and Apple-style PDF export.

**Status:** Work in progress. Backend foundation under construction.

## Stack

- **Backend:** Python 3.11+, FastAPI, uvicorn, SQLite
- **LLM:** Anthropic Claude (Sonnet 4.6 for skills, Haiku 4.5 for routing)
- **Frontend:** HTML + Tailwind CDN + vanilla JS (no build step)
- **Scraping:** httpx + Firecrawl fallback
- **PDF:** weasyprint
- **Deploy:** Railway

## Quick start (local)

```bash
# 1. Clone and enter
git clone https://github.com/fheinent/brandlens.git
cd brandlens

# 2. Python 3.11 virtualenv
python3.11 -m venv venv
source venv/bin/activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment
cp .env.example .env
# Edit .env and add your API keys

# 5. Run dev server
uvicorn main:app --reload
```

App available at http://localhost:8000.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system design, agent orchestration, and data flow.

## License

MIT
