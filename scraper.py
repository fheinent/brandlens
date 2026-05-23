"""HTTP scraping with Firecrawl fallback."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Optional

import httpx

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/130.0 Safari/537.36"
)
HTTPX_TIMEOUT = 12.0
FIRECRAWL_TIMEOUT = 60.0
MAX_CONTENT_CHARS = 12000
THIN_CONTENT_THRESHOLD = 500


@dataclass
class ScrapeResult:
    url: str
    content: str
    title: str
    used_fallback: bool
    error: Optional[str] = None


def clean_html(html: str) -> str:
    html = re.sub(r"<script[^>]*>.*?</script>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    html = re.sub(r"<style[^>]*>.*?</style>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    html = re.sub(r"<noscript[^>]*>.*?</noscript>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:MAX_CONTENT_CHARS]


def extract_title(html: str) -> str:
    m = re.search(r"<title[^>]*>(.*?)</title>", html, flags=re.IGNORECASE | re.DOTALL)
    return (m.group(1).strip() if m else "")[:200]


async def fetch_with_httpx(url: str) -> tuple[str, str]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9,es;q=0.8",
    }
    async with httpx.AsyncClient(
        headers=headers, follow_redirects=True, timeout=HTTPX_TIMEOUT
    ) as client:
        response = await client.get(url)
        response.raise_for_status()
        ctype = response.headers.get("content-type", "").lower()
        if "text/html" not in ctype:
            raise ValueError(f"non-HTML response: {ctype}")
        return response.text, extract_title(response.text)


async def fetch_with_firecrawl(url: str) -> tuple[str, str]:
    api_key = os.getenv("FIRECRAWL_API_KEY")
    if not api_key:
        raise RuntimeError("FIRECRAWL_API_KEY is not set")
    api_url = "https://api.firecrawl.dev/v1/scrape"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {"url": url, "formats": ["markdown"], "onlyMainContent": True}
    async with httpx.AsyncClient(timeout=FIRECRAWL_TIMEOUT) as client:
        response = await client.post(api_url, headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()
        if not data.get("success"):
            raise RuntimeError(f"Firecrawl error: {data.get('error')}")
        result = data.get("data", {})
        markdown = result.get("markdown") or ""
        title = (result.get("metadata") or {}).get("title", "")
        return markdown, title


async def scrape(url: str) -> ScrapeResult:
    """Try httpx first; fall back to Firecrawl if blocked or content is thin."""
    if not url.startswith(("http://", "https://")):
        url = "https://" + url

    httpx_error: Optional[str] = None
    try:
        html, title = await fetch_with_httpx(url)
        content = clean_html(html)
        if len(content) >= THIN_CONTENT_THRESHOLD:
            return ScrapeResult(url=url, content=content, title=title, used_fallback=False)
        httpx_error = f"thin content ({len(content)} chars)"
    except Exception as e:
        httpx_error = f"{type(e).__name__}: {e}"

    try:
        markdown, title = await fetch_with_firecrawl(url)
        content = markdown[:MAX_CONTENT_CHARS] if markdown else ""
        if not content:
            return ScrapeResult(
                url=url,
                content="",
                title=title,
                used_fallback=True,
                error=f"httpx: {httpx_error}; firecrawl: empty content",
            )
        return ScrapeResult(url=url, content=content, title=title, used_fallback=True)
    except Exception as e:
        return ScrapeResult(
            url=url,
            content="",
            title="",
            used_fallback=True,
            error=f"httpx: {httpx_error}; firecrawl: {type(e).__name__}: {e}",
        )
