"""Shared pytest fixtures."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import pytest

from db import init_db


@pytest.fixture
def tmp_db(tmp_path):
    """Fresh temporary SQLite DB per test."""
    path = tmp_path / "test.db"
    init_db(path)
    return path
