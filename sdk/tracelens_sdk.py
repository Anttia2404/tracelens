"""
TraceLens Zero-Dependency Python Instrumentation SDK.

Drop `@trace_span` onto any Python / FastAPI / RAG function to record nested
OpenTelemetry-style spans and flush them to a running TraceLens Collector.

Usage:
    python sdk/tracelens_sdk.py
"""
from __future__ import annotations

import contextvars
import functools
import json
import time
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

_active_trace: contextvars.ContextVar["TraceSession | None"] = contextvars.ContextVar(
    "tracelens_active_trace", default=None
)
_active_span_id: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "tracelens_active_span_id", default=None
)


class TraceSession:
    def __init__(
        self,
        name: str,
        root_service: str,
        collector_url: str = "http://127.0.0.1:8790/api/traces/ingest",
    ) -> None:
        self.trace_id = f"tr_sdk_{uuid.uuid4().hex[:8]}"
        self.name = name
        self.root_service = root_service
        self.collector_url = collector_url
        self.t0 = time.perf_counter()
        self.spans: list[dict[str, Any]] = []
        self._token = None

    def __enter__(self) -> "TraceSession":
        self._token = _active_trace.set(self)
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        if self._token is not None:
            _active_trace.reset(self._token)
        self.flush()

    def record_span(self, span: dict[str, Any]) -> None:
        self.spans.append(span)

    def flush(self) -> None:
        payload = {
            "trace_id": self.trace_id,
            "name": self.name,
            "root_service": self.root_service,
            "environment": "local-sdk",
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "spans": self.spans,
        }
        req = urllib.request.Request(
            self.collector_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=3) as resp:
                print(f"[TraceLens SDK] Flushed {len(self.spans)} spans -> HTTP {resp.status} ({self.trace_id})")
        except Exception as err:
            print(f"[TraceLens SDK] Collector unreachable ({err}). Payload ready:\n{json.dumps(payload, indent=2)}")


def trace_span(
    service: str,
    operation: str | None = None,
    kind: str = "INTERNAL",
    tokens_in: int = 0,
    tokens_out: int = 0,
    cost_usd: float = 0.0,
) -> Callable:
    def decorator(fn: Callable) -> Callable:
        op_name = operation or fn.__name__

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            session = _active_trace.get()
            if session is None:
                return fn(*args, **kwargs)

            span_id = f"sp_{uuid.uuid4().hex[:6]}"
            parent_id = _active_span_id.get()
            start_ms = round((time.perf_counter() - session.t0) * 1000.0, 2)
            tok = _active_span_id.set(span_id)
            status = "OK"
            attrs: dict[str, Any] = {"fn.name": fn.__name__}
            try:
                return fn(*args, **kwargs)
            except Exception as exc:
                status = "ERROR"
                attrs["error.message"] = str(exc)
                raise
            finally:
                duration_ms = round((time.perf_counter() - session.t0) * 1000.0 - start_ms, 2)
                _active_span_id.reset(tok)
                session.record_span(
                    {
                        "span_id": span_id,
                        "parent_span_id": parent_id,
                        "trace_id": session.trace_id,
                        "service": service,
                        "operation": op_name,
                        "kind": kind,
                        "start_ms": start_ms,
                        "duration_ms": duration_ms,
                        "status": status,
                        "tokens_in": tokens_in,
                        "tokens_out": tokens_out,
                        "cost_usd": cost_usd,
                        "attributes": attrs,
                        "events": [],
                    }
                )

        return wrapper

    return decorator


if __name__ == "__main__":
    @trace_span("es-retriever", "elasticsearch.hybrid_search", kind="RETRIEVAL")
    def retrieve_docs():
        time.sleep(0.12)
        return ["chunk_1", "chunk_2", "chunk_3"]

    @trace_span("llm-engine", "gemini.synthesize", kind="LLM", tokens_in=3900, tokens_out=210, cost_usd=0.0085)
    def generate_answer(chunks):
        time.sleep(0.35)
        return f"Answered using {len(chunks)} chunks"

    @trace_span("rag-api", "POST /sdk/demo-rag", kind="HTTP")
    def handle_request():
        chunks = retrieve_docs()
        return generate_answer(chunks)

    with TraceSession("POST /sdk/demo-rag (Python SDK)", root_service="rag-api"):
        print(handle_request())
