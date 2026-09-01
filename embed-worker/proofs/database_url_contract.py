#!/usr/bin/env python3
"""Focused contract for cross-client PostgreSQL URL normalization."""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WORKER_DIR = os.path.dirname(HERE)
sys.path.insert(0, WORKER_DIR)

from database_url import normalize_database_url  # noqa: E402


source = (
    "postgresql://worker:password@example.test:5432/postgres"
    "?sslmode=require&uselibpqcompat=true&application_name=rora-worker"
)
normalized = normalize_database_url(source)

assert "uselibpqcompat" not in normalized
assert "sslmode=require" in normalized
assert "application_name=rora-worker" in normalized
assert normalized.startswith("postgresql://worker:password@example.test:5432/postgres?")
assert normalize_database_url("") == ""

print("Embedding worker database URL contract — passed")
