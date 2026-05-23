"""Tests for the SQLite layer."""

from __future__ import annotations

import pytest

from db import (
    add_message,
    cache_get,
    cache_set,
    create_conversation,
    get_conversation,
    get_report,
    list_conversations,
    list_messages,
    normalize_url,
    save_report,
)


def test_normalize_url_strips_scheme_and_www():
    assert normalize_url("https://www.Stripe.com/") == "stripe.com"
    assert normalize_url("http://mercadona.es/inicio") == "mercadona.es/inicio"
    assert normalize_url("notion.so") == "notion.so"
    assert normalize_url("  HTTPS://Linear.app/  ") == "linear.app"


def test_create_and_list_conversations(tmp_db):
    cid = create_conversation("Analyze stripe.com", "RESEARCH", db_path=tmp_db)
    assert cid > 0
    convs = list_conversations(db_path=tmp_db)
    assert len(convs) == 1
    assert convs[0]["title"] == "Analyze stripe.com"
    assert convs[0]["skill"] == "RESEARCH"


def test_invalid_skill_rejected(tmp_db):
    with pytest.raises(Exception):
        create_conversation("bad", "INVALID_SKILL", db_path=tmp_db)


def test_messages_attached_to_conversation(tmp_db):
    cid = create_conversation("test", "KNOWLEDGE", db_path=tmp_db)
    add_message(cid, "user", "what is JTBD?", db_path=tmp_db)
    add_message(cid, "agent", "JTBD is a framework", db_path=tmp_db)
    msgs = list_messages(cid, db_path=tmp_db)
    assert len(msgs) == 2
    assert msgs[0]["role"] == "user"
    assert msgs[1]["role"] == "agent"


def test_get_conversation_missing(tmp_db):
    assert get_conversation(9999, db_path=tmp_db) is None


def test_save_and_get_report(tmp_db):
    cid = create_conversation("report test", "RESEARCH", db_path=tmp_db)
    rid = save_report(cid, "https://stripe.com", "## Executive Summary\nReal content", db_path=tmp_db)
    rep = get_report(rid, db_path=tmp_db)
    assert rep is not None
    assert rep["url"] == "https://stripe.com"
    assert "Executive Summary" in rep["report_markdown"]
    assert rep["competitor_url"] is None


def test_save_report_with_competitor(tmp_db):
    cid = create_conversation("comp", "RESEARCH_COMPETITOR", db_path=tmp_db)
    rid = save_report(
        cid,
        "https://adidas.com",
        "Adidas report",
        competitor_url="https://nike.com",
        competitor_report_markdown="Nike report",
        db_path=tmp_db,
    )
    rep = get_report(rid, db_path=tmp_db)
    assert rep["competitor_url"] == "https://nike.com"
    assert rep["competitor_report_markdown"] == "Nike report"


def test_cache_hit_within_ttl(tmp_db):
    cache_set("https://stripe.com", "cached content v1", db_path=tmp_db)
    hit = cache_get("https://STRIPE.com/", db_path=tmp_db)
    assert hit == "cached content v1"


def test_cache_miss_on_missing_url(tmp_db):
    assert cache_get("https://never-cached.com", db_path=tmp_db) is None


def test_cache_overwrite(tmp_db):
    cache_set("https://stripe.com", "v1", db_path=tmp_db)
    cache_set("https://stripe.com", "v2", db_path=tmp_db)
    assert cache_get("https://stripe.com", db_path=tmp_db) == "v2"


def test_foreign_key_cascade(tmp_db):
    cid = create_conversation("cascade", "RESEARCH", db_path=tmp_db)
    add_message(cid, "user", "hi", db_path=tmp_db)
    save_report(cid, "https://stripe.com", "report", db_path=tmp_db)

    import sqlite3
    with sqlite3.connect(tmp_db) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("DELETE FROM conversations WHERE id = ?", (cid,))
        conn.commit()
        n_msgs = conn.execute("SELECT COUNT(*) FROM messages WHERE conversation_id = ?", (cid,)).fetchone()[0]
        n_reps = conn.execute("SELECT COUNT(*) FROM reports WHERE conversation_id = ?", (cid,)).fetchone()[0]
    assert n_msgs == 0
    assert n_reps == 0
