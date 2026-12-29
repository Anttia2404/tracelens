from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

SpanKind = Literal["HTTP", "DB", "LLM", "RETRIEVAL", "CACHE", "QUEUE", "INTERNAL"]
SpanStatus = Literal["OK", "ERROR", "TIMEOUT"]


class SpanEvent(BaseModel):
    timestamp_ms: float
    name: str
    detail: str = ""


class SpanModel(BaseModel):
    span_id: str
    parent_span_id: str | None = None
    trace_id: str
    service: str
    operation: str
    kind: SpanKind = "INTERNAL"
    start_ms: float = Field(ge=0)
    duration_ms: float = Field(ge=0)
    status: SpanStatus = "OK"
    tokens_in: int = Field(default=0, ge=0)
    tokens_out: int = Field(default=0, ge=0)
    cost_usd: float = Field(default=0.0, ge=0.0)
    attributes: dict[str, Any] = Field(default_factory=dict)
    events: list[SpanEvent] = Field(default_factory=list)


class TraceIngestRequest(BaseModel):
    trace_id: str
    name: str
    root_service: str
    environment: str = "production"
    timestamp: str
    spans: list[SpanModel]


class AnomalyFinding(BaseModel):
    code: str
    severity: Literal["high", "medium", "low"]
    title: str
    detail: str
    affected_span_ids: list[str] = Field(default_factory=list)


class AnalyzedTrace(BaseModel):
    trace_id: str
    name: str
    root_service: str
    environment: str
    timestamp: str
    status: SpanStatus
    total_duration_ms: float
    total_tokens: int
    total_cost_usd: float
    span_count: int
    critical_path_span_ids: list[str]
    self_time_by_span: dict[str, float]
    anomalies: list[AnomalyFinding]
    spans: list[SpanModel]


class ReplayConfig(BaseModel):
    enable_semantic_cache: bool = False
    batch_db_queries: bool = False
    llm_model_tier: Literal["pro", "flash", "mini"] = "pro"
    rag_top_k: int = Field(default=6, ge=2, le=12)
    enable_parallel_retrieval: bool = False


class SpanDiffItem(BaseModel):
    span_id: str
    operation: str
    kind: SpanKind
    before_ms: float
    after_ms: float
    delta_ms: float
    before_cost_usd: float
    after_cost_usd: float
    note: str


class ReplayResult(BaseModel):
    trace_id: str
    config: ReplayConfig
    before_duration_ms: float
    after_duration_ms: float
    latency_saved_ms: float
    latency_saved_pct: float
    before_cost_usd: float
    after_cost_usd: float
    cost_saved_pct: float
    replayed_spans: list[SpanModel]
    diffs: list[SpanDiffItem]


class MetricsSummary(BaseModel):
    total_traces: int
    error_rate_pct: float
    p50_ms: float
    p95_ms: float
    p99_ms: float
    total_tokens: int
    total_cost_usd: float
    anomaly_count: int
