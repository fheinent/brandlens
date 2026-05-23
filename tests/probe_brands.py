"""Pre-flight probe: scrape the 10 eval brands and report which need Firecrawl fallback."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scraper import scrape

BRANDS = [
    ("Stripe", "https://stripe.com"),
    ("Notion", "https://notion.so"),
    ("Linear", "https://linear.app"),
    ("Vercel", "https://vercel.com"),
    ("Figma", "https://figma.com"),
    ("Mercadona", "https://mercadona.es"),
    ("El Corte Inglés", "https://elcorteingles.es"),
    ("Pepephone", "https://pepephone.com"),
    ("Zara", "https://zara.com"),
    ("Glovo", "https://glovoapp.com"),
]


async def probe_one(name: str, url: str) -> dict:
    result = await scrape(url)
    return {
        "name": name,
        "url": url,
        "ok": result.error is None and len(result.content) > 0,
        "content_chars": len(result.content),
        "used_fallback": result.used_fallback,
        "title": (result.title or "")[:80],
        "error": result.error,
    }


async def main() -> None:
    print(f"\nProbing {len(BRANDS)} brands...\n")
    results = await asyncio.gather(*(probe_one(n, u) for n, u in BRANDS))

    print(f"{'BRAND':<18} {'STATUS':<7} {'CHARS':>7}  {'PATH':<10} TITLE / ERROR")
    print("-" * 90)
    for r in results:
        status = "OK" if r["ok"] else "FAIL"
        path = "firecrawl" if r["used_fallback"] else "httpx"
        info = r["error"] if not r["ok"] else r["title"]
        print(f"{r['name']:<18} {status:<7} {r['content_chars']:>7}  {path:<10} {info[:60]}")

    n_ok = sum(1 for r in results if r["ok"])
    n_fb = sum(1 for r in results if r["used_fallback"] and r["ok"])
    print(f"\nSummary: {n_ok}/{len(results)} OK  |  {n_fb} required Firecrawl fallback")

    if n_ok < len(results):
        print("\nFailures need a substitute brand before locking the eval set.")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
