"""SQLite schema and CRUD for BrandLens."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, Optional

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "brandlens.db"


def get_db_path() -> Path:
    override = os.getenv("BRANDLENS_DB_PATH")
    return Path(override) if override else DEFAULT_DB_PATH


SCHEMA = """
CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    skill TEXT NOT NULL CHECK (skill IN ('KNOWLEDGE', 'RESEARCH', 'RESEARCH_COMPETITOR')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'agent')),
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    report_markdown TEXT NOT NULL,
    competitor_url TEXT,
    competitor_report_markdown TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS analysis_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url_normalized TEXT NOT NULL UNIQUE,
    report_markdown TEXT NOT NULL,
    cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_cache_url ON analysis_cache(url_normalized);
CREATE INDEX IF NOT EXISTS idx_cache_time ON analysis_cache(cached_at);
"""


def init_db(db_path: Optional[Path] = None) -> None:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as conn:
        conn.executescript(SCHEMA)
        conn.commit()


@contextmanager
def get_connection(db_path: Optional[Path] = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


# ---------- Conversations ----------

def create_conversation(title: str, skill: str, db_path: Optional[Path] = None) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            "INSERT INTO conversations (title, skill) VALUES (?, ?)",
            (title, skill),
        )
        return cur.lastrowid


def list_conversations(db_path: Optional[Path] = None) -> list[dict]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT id, title, skill, created_at, updated_at FROM conversations ORDER BY updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def get_conversation(conv_id: int, db_path: Optional[Path] = None) -> Optional[dict]:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT id, title, skill, created_at, updated_at FROM conversations WHERE id = ?",
            (conv_id,),
        ).fetchone()
        return dict(row) if row else None


# ---------- Messages ----------

def add_message(conversation_id: int, role: str, content: str, db_path: Optional[Path] = None) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
            (conversation_id, role, content),
        )
        conn.execute(
            "UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (conversation_id,),
        )
        return cur.lastrowid


def list_messages(conversation_id: int, db_path: Optional[Path] = None) -> list[dict]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            (conversation_id,),
        ).fetchall()
        return [dict(r) for r in rows]


# ---------- Reports ----------

def save_report(
    conversation_id: int,
    url: str,
    report_markdown: str,
    competitor_url: Optional[str] = None,
    competitor_report_markdown: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """INSERT INTO reports
               (conversation_id, url, report_markdown, competitor_url, competitor_report_markdown)
               VALUES (?, ?, ?, ?, ?)""",
            (conversation_id, url, report_markdown, competitor_url, competitor_report_markdown),
        )
        return cur.lastrowid


def get_report(report_id: int, db_path: Optional[Path] = None) -> Optional[dict]:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM reports WHERE id = ?",
            (report_id,),
        ).fetchone()
        return dict(row) if row else None


# ---------- Cache (24h TTL) ----------

CACHE_TTL_SECONDS = 86400


def normalize_url(url: str) -> str:
    """Cache key: lowercase, strip scheme + www, no trailing slash."""
    url = url.strip().lower()
    if url.startswith("http://"):
        url = url[7:]
    elif url.startswith("https://"):
        url = url[8:]
    if url.startswith("www."):
        url = url[4:]
    return url.rstrip("/")


def cache_get(url: str, db_path: Optional[Path] = None) -> Optional[str]:
    key = normalize_url(url)
    with get_connection(db_path) as conn:
        row = conn.execute(
            """SELECT report_markdown,
                      (strftime('%s', 'now') - strftime('%s', cached_at)) AS age_seconds
               FROM analysis_cache
               WHERE url_normalized = ?""",
            (key,),
        ).fetchone()
        if row and row["age_seconds"] < CACHE_TTL_SECONDS:
            return row["report_markdown"]
        return None


def cache_set(url: str, report_markdown: str, db_path: Optional[Path] = None) -> None:
    key = normalize_url(url)
    with get_connection(db_path) as conn:
        conn.execute(
            """INSERT INTO analysis_cache (url_normalized, report_markdown, cached_at)
               VALUES (?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT(url_normalized) DO UPDATE SET
                 report_markdown = excluded.report_markdown,
                 cached_at = CURRENT_TIMESTAMP""",
            (key, report_markdown),
        )
