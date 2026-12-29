# TraceLens — Distributed Tracing & AI/RAG Replay Debugger

**TraceLens** is a lightweight, full-stack **OpenTelemetry-compatible Observability & What-If Replay Workbench** engineered for debugging microservices and LLM/RAG pipelines.

Built by **Võ Tấn Tài (`Anttia2404`)** to combine real distributed-systems algorithms (Critical Path DAG analysis, interval-merged self-time, linear P95/P99 telemetry, async-safe Python `contextvars` instrumentation) with a modern interactive flamegraph UI.

---

## Architecture

```
Your Python / RAG App (@trace_span SDK)
        │  HTTP POST /api/traces/ingest (OTel-style Span Tree JSON)
        ▼
FastAPI Telemetry Collector (:8790)
   ├── SQLite WAL Persistent Store (storage.py)
   ├── Critical Path DAG & Anomaly Analyzer (analyzer.py)
   │      • Longest blocking serial chain (Critical Path)
   │      • Interval-merged Exclusive Self-Time
   │      • Automatic N+1 DB, LLM Token Bloat, Bottleneck & Timeout detection
   ├── Deterministic What-If Replay & Diff Engine (replay.py)
   └── Real-Time SSE Stream (/api/stream)
        │
        ▼
React 19 + TypeScript Observability Workbench (:5174 / Vercel)
   ├── Interactive Span Waterfall / Flamegraph with Critical Path Highlight
   ├── Span Deep Inspector (Attributes, SQL, Tokens, Cost, Span Events)
   ├── What-If Replay & Side-by-Side Diff (Semantic Cache, DB Batching, Model Tier, RAG top_k)
   └── Graceful Embedded TS Engine fallback for zero-backend static demos
```

---

## What You Learn & Can Explain in Technical Interviews

1. **OpenTelemetry Data Model (`trace_id`, `span_id`, `parent_span_id`, `events`, `attributes`)** — how distributed calls across services reconstruct into a causal tree.
2. **DAG Critical Path Algorithm (`backend/app/analyzer.py`)** — why optimizing a parallel non-critical span saves `0ms`, and how walking strictly preceding serial blockers identifies true end-to-end bottlenecks.
3. **Interval-Merged Self-Time** — why naive `parent.duration - sum(children.duration)` fails under concurrency, and how sorting + merging `[start, end]` intervals solves it in $O(k \log k)$.
4. **Tail Latency Percentiles (P50 / P95 / P99)** — why averages hide tail spikes and how linear interpolation percentiles work.
5. **Async-Safe Context Propagation (`sdk/tracelens_sdk.py`)** — using Python `contextvars.ContextVar` inside a zero-dependency `@trace_span` decorator to link nested spans safely across async/concurrent requests.
6. **Production Anti-Pattern Detection** — automatically catching **N+1 ORM DB queries**, **LLM prompt token bloat**, **504 cascading timeouts**, and **single-span bottlenecks**.

---

## Quick Start (Local Full-Stack)

### 1. Backend Collector + Unit Tests
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8790
```

### 2. Frontend Workbench
```powershell
cd frontend
npm install
npm run dev -- --port 5174
```

### 3. Stream Live Spans from the Python SDK
```powershell
python sdk/tracelens_sdk.py
```

### Or Run Everything with Docker Compose
```powershell
docker compose up --build
```
