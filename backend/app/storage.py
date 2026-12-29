from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from .analyzer import analyze_trace
from .models import AnalyzedTrace, SpanModel, TraceIngestRequest


class TraceStorage:
    """SQLite (WAL mode) persistent store for OpenTelemetry-style traces and spans."""

    def __init__(self, db_path: str | Path = "tracelens.db") -> None:
        self.db_path = Path(db_path)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS traces (
                    trace_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    root_service TEXT NOT NULL,
                    environment TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    payload_json TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_traces_ts ON traces(timestamp DESC);
                """
            )

    def save_trace(self, trace: TraceIngestRequest) -> AnalyzedTrace:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO traces (trace_id, name, root_service, environment, timestamp, payload_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    trace.trace_id,
                    trace.name,
                    trace.root_service,
                    trace.environment,
                    trace.timestamp,
                    trace.model_dump_json(),
                ),
            )
        return analyze_trace(trace)

    def list_traces(self, limit: int = 50) -> list[AnalyzedTrace]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM traces ORDER BY timestamp DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [analyze_trace(TraceIngestRequest.model_validate_json(r["payload_json"])) for r in rows]

    def get_trace(self, trace_id: str) -> AnalyzedTrace | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM traces WHERE trace_id = ?",
                (trace_id,),
            ).fetchone()
        if not row:
            return None
        return analyze_trace(TraceIngestRequest.model_validate_json(row["payload_json"]))

    def count(self) -> int:
        with self._connect() as conn:
            row = conn.execute("SELECT COUNT(*) AS cnt FROM traces").fetchone()
        return int(row["cnt"]) if row else 0
