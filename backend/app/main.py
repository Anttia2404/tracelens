from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .analyzer import summarize_metrics
from .models import AnalyzedTrace, MetricsSummary, ReplayConfig, ReplayResult, TraceIngestRequest
from .replay import simulate_replay
from .seed import build_seed_traces, build_simulated_trace
from .storage import TraceStorage

storage = TraceStorage()
sse_subscribers: list[asyncio.Queue[str]] = []
sim_counter = 100


@asynccontextmanager
async def lifespan(_: FastAPI):
    if storage.count() == 0:
        for trace in build_seed_traces():
            storage.save_trace(trace)
    yield


app = FastAPI(
    title="TraceLens Collector & Replay API",
    version="1.0.0",
    description="OpenTelemetry-compatible Distributed Tracing & AI/RAG Replay Debugger backend.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


async def broadcast_trace(analyzed: AnalyzedTrace) -> None:
    payload = analyzed.model_dump_json()
    for queue in list(sse_subscribers):
        await queue.put(payload)


@app.get("/api/health")
def health() -> dict[str, object]:
    return {"status": "ok", "service": "tracelens-collector", "stored_traces": storage.count()}


@app.get("/api/traces", response_model=list[AnalyzedTrace])
def list_traces(limit: int = 50) -> list[AnalyzedTrace]:
    return storage.list_traces(limit=limit)


@app.get("/api/traces/{trace_id}", response_model=AnalyzedTrace)
def get_trace(trace_id: str) -> AnalyzedTrace:
    trace = storage.get_trace(trace_id)
    if not trace:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found")
    return trace


@app.post("/api/traces/ingest", response_model=AnalyzedTrace, status_code=201)
async def ingest_trace(payload: TraceIngestRequest) -> AnalyzedTrace:
    analyzed = storage.save_trace(payload)
    await broadcast_trace(analyzed)
    return analyzed


@app.post("/api/traces/simulate", response_model=AnalyzedTrace, status_code=201)
async def simulate_live_trace() -> AnalyzedTrace:
    global sim_counter
    sim_counter += 1
    analyzed = storage.save_trace(build_simulated_trace(sim_counter))
    await broadcast_trace(analyzed)
    return analyzed


@app.post("/api/traces/{trace_id}/replay", response_model=ReplayResult)
def replay_trace(trace_id: str, config: ReplayConfig) -> ReplayResult:
    trace = storage.get_trace(trace_id)
    if not trace:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found")
    return simulate_replay(trace, config)


@app.get("/api/metrics", response_model=MetricsSummary)
def get_metrics() -> MetricsSummary:
    return summarize_metrics(storage.list_traces(limit=200))


@app.get("/api/stream")
async def stream_traces() -> StreamingResponse:
    queue: asyncio.Queue[str] = asyncio.Queue()
    sse_subscribers.append(queue)

    async def event_generator():
        try:
            yield f"event: connected\ndata: {json.dumps({'status': 'live'})}\n\n"
            while True:
                data = await queue.get()
                yield f"event: trace\ndata: {data}\n\n"
        finally:
            if queue in sse_subscribers:
                sse_subscribers.remove(queue)

    return StreamingResponse(event_generator(), media_type="text/event-stream")
