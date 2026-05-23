"""Tests for the scraping module."""

from __future__ import annotations

import pytest

from scraper import clean_html, extract_title, scrape


def test_clean_html_strips_scripts_and_styles():
    html = """
    <html><head><style>body { color: red; }</style></head>
    <body><script>alert('hi');</script>
    <h1>Hello</h1><p>World</p>
    </body></html>
    """
    cleaned = clean_html(html)
    assert "alert" not in cleaned
    assert "color: red" not in cleaned
    assert "Hello" in cleaned
    assert "World" in cleaned


def test_clean_html_truncates_long_content():
    long_text = "<p>" + ("word " * 5000) + "</p>"
    cleaned = clean_html(long_text)
    assert len(cleaned) <= 12000


def test_extract_title():
    html = "<html><head><title>Stripe — Payments</title></head><body></body></html>"
    assert extract_title(html) == "Stripe — Payments"


def test_extract_title_missing_returns_empty():
    assert extract_title("<html><body>no title</body></html>") == ""


@pytest.mark.asyncio
async def test_scrape_simple_static_site():
    """Smoke: httpbin/html is content-rich enough to skip the Firecrawl fallback."""
    result = await scrape("https://httpbin.org/html")
    assert result.error is None
    assert result.used_fallback is False
    assert len(result.content) >= 500


@pytest.mark.asyncio
async def test_scrape_thin_content_triggers_fallback():
    """example.com has < 500 chars of clean text, so scrape must escalate to Firecrawl."""
    result = await scrape("https://example.com")
    assert result.error is None
    assert result.used_fallback is True
    assert len(result.content) > 0


@pytest.mark.asyncio
async def test_scrape_normalizes_missing_scheme():
    result = await scrape("example.com")
    assert result.url.startswith("https://")
