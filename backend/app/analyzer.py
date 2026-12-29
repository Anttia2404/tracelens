from __future__ import annotations

import math
from collections import defaultdict
from .models import AnalyzedTrace, AnomalyFinding, MetricsSummary, SpanModel, SpanStatus, TraceIngestRequest


def compute_percentile(values: list[float], p: float) -> float:
    """Linear interpolation percentile (matching NumPy/OpenTelemetry conventions)."""
    if not values:
        return 0.0
    ordered = sorted(values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    k = (len(ordered) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return round(ordered[int(k)], 2)
    return round(ordered[f] * (c - k) + ordered[c] * (k - f), 2)


def compute_self_times(spans: list[SpanModel]) -> dict[str, float]:
    """Calculates exclusive self-time per span by subtracting merged child intervals."""
    children_map: dict[str, list[SpanModel]] = defaultdict(list)
    for sp in spans:
        if sp.parent_span_id:
            children_map[sp.parent_span_id].append(sp)

    self_times: dict[str, float] = {}
    for sp in spans:
        children = children_map.get(sp.span_id, [])
        if not children:
            self_times[sp.span_id] = round(sp.duration_ms, 2)
            continue

        # Merge overlapping child intervals so parallel spans are not double-subtracted
        intervals = sorted(
            (max(sp.start_ms, c.start_ms), min(sp.start_ms + sp.duration_ms, c.start_ms + c.duration_ms))
            for c in children
            if c.duration_ms > 0
        )
        merged_child_ms = 0.0
        cur_start, cur_end = -1.0, -1.0
        for s, e in intervals:
            if e <= s:
                continue
            if cur_start < 0:
                cur_start, cur_end = s, e
            elif s <= cur_end:
                cur_end = max(cur_end, e)
            else:
                merged_child_ms += cur_end - cur_start
                cur_start, cur_end = s, e
        if cur_start >= 0:
            merged_child_ms += cur_end - cur_start

        self_times[sp.span_id] = round(max(0.0, sp.duration_ms - merged_child_ms), 2)

    return self_times


def compute_critical_path(spans: list[SpanModel]) -> list[str]:
    """
    Identifies the critical path of a distributed trace tree.
    Walks from the root span down the chain of child spans that dictate the
    latest finishing boundary (blocking serial dependencies).
    """
    if not spans:
        return []

    by_id = {sp.span_id: sp for sp in spans}
    children_map: dict[str, list[SpanModel]] = defaultdict(list)
    roots: list[SpanModel] = []

    for sp in spans:
        if sp.parent_span_id and sp.parent_span_id in by_id:
            children_map[sp.parent_span_id].append(sp)
        else:
            roots.append(sp)

    root = max(roots, key=lambda s: s.start_ms + s.duration_ms)
    critical: list[str] = []

    def walk(node: SpanModel) -> None:
        critical.append(node.span_id)
        kids = children_map.get(node.span_id, [])
        if not kids:
            return
        # Sort children by end time descending; pick the last-finishing child,
        # then recursively include any strictly preceding blocking sibling whose
        # end time precedes the selected child's start time (serial chain).
        kids_sorted = sorted(kids, key=lambda c: c.start_ms + c.duration_ms, reverse=True)
        chain: list[SpanModel] = [kids_sorted[0]]
        cursor_start = kids_sorted[0].start_ms
        for candidate in kids_sorted[1:]:
            cand_end = candidate.start_ms + candidate.duration_ms
            if cand_end <= cursor_start + 5.0:
                chain.append(candidate)
                cursor_start = candidate.start_ms
        for item in reversed(chain):
            walk(item)

    walk(root)
    return critical


def detect_anomalies(spans: list[SpanModel], total_duration_ms: float) -> list[AnomalyFinding]:
    """Detects common production latency & AI/RAG anti-patterns automatically."""
    findings: list[AnomalyFinding] = []

    # 1. N+1 Database Query Pattern (4+ DB spans sharing the same parent)
    db_by_parent: dict[str, list[SpanModel]] = defaultdict(list)
    for sp in spans:
        if sp.kind == "DB" and sp.parent_span_id:
            db_by_parent[sp.parent_span_id].append(sp)

    for parent_id, db_spans in db_by_parent.items():
        if len(db_spans) >= 4:
            total_db = round(sum(s.duration_ms for s in db_spans), 1)
            findings.append(
                AnomalyFinding(
                    code="N_PLUS_ONE_DB",
                    severity="high",
                    title=f"N+1 Query Pattern ({len(db_spans)} sequential DB calls)",
                    detail=f"Parent span {parent_id} issued {len(db_spans)} DB queries totaling {total_db}ms. Batch with WHERE IN / JOIN.",
                    affected_span_ids=[s.span_id for s in db_spans],
                )
            )

    # 2. LLM Prompt Token Bloat (> 3,500 input tokens on a single LLM call)
    bloated_llm = [s for s in spans if s.kind == "LLM" and s.tokens_in >= 3500]
    if bloated_llm:
        max_tok = max(s.tokens_in for s in bloated_llm)
        findings.append(
            AnomalyFinding(
                code="LLM_TOKEN_BLOAT",
                severity="medium",
                title=f"LLM Context Bloat ({max_tok:,} input tokens)",
                detail="Excessive retrieved chunks inflate TTFT latency and token cost. Reduce top_k or apply reranking/compression.",
                affected_span_ids=[s.span_id for s in bloated_llm],
            )
        )

    # 3. Timeout / Cascading Error
    err_spans = [s for s in spans if s.status in ("ERROR", "TIMEOUT")]
    if err_spans:
        findings.append(
            AnomalyFinding(
                code="ERROR_CASCADE",
                severity="high",
                title=f"{len(err_spans)} Failing / Timed-out Span(s)",
                detail=f"Failure originated in {err_spans[-1].service}:{err_spans[-1].operation} ({err_spans[-1].status}).",
                affected_span_ids=[s.span_id for s in err_spans],
            )
        )

    # 4. Single Span Dominating > 60% of End-to-End Latency
    if total_duration_ms > 500:
        self_times = compute_self_times(spans)
        for sp in spans:
            if self_times.get(sp.span_id, 0.0) / total_duration_ms >= 0.55:
                pct = round((self_times[sp.span_id] / total_duration_ms) * 100)
                findings.append(
                    AnomalyFinding(
                        code="BOTTLENECK_SPAN",
                        severity="medium",
                        title=f"Single Bottleneck Span ({pct}% of trace)",
                        detail=f"{sp.service} · {sp.operation} consumes {self_times[sp.span_id]}ms self-time alone.",
                        affected_span_ids=[sp.span_id],
                    )
                )

    return findings


def analyze_trace(raw: TraceIngestRequest) -> AnalyzedTrace:
    spans = raw.spans
    if not spans:
        return AnalyzedTrace(
            trace_id=raw.trace_id,
            name=raw.name,
            root_service=raw.root_service,
            environment=raw.environment,
            timestamp=raw.timestamp,
            status="OK",
            total_duration_ms=0.0,
            total_tokens=0,
            total_cost_usd=0.0,
            span_count=0,
            critical_path_span_ids=[],
            self_time_by_span={},
            anomalies=[],
            spans=[],
        )

    min_start = min(s.start_ms for s in spans)
    max_end = max(s.start_ms + s.duration_ms for s in spans)
    total_duration = round(max_end - min_start, 2)
    total_tokens = sum(s.tokens_in + s.tokens_out for s in spans)
    total_cost = round(sum(s.cost_usd for s in spans), 6)

    status: SpanStatus = "OK"
    if any(s.status == "TIMEOUT" for s in spans):
        status = "TIMEOUT"
    elif any(s.status == "ERROR" for s in spans):
        status = "ERROR"

    return AnalyzedTrace(
        trace_id=raw.trace_id,
        name=raw.name,
        root_service=raw.root_service,
        environment=raw.environment,
        timestamp=raw.timestamp,
        status=status,
        total_duration_ms=total_duration,
        total_tokens=total_tokens,
        total_cost_usd=total_cost,
        span_count=len(spans),
        critical_path_span_ids=compute_critical_path(spans),
        self_time_by_span=compute_self_times(spans),
        anomalies=detect_anomalies(spans, total_duration),
        spans=spans,
    )


def summarize_metrics(traces: list[AnalyzedTrace]) -> MetricsSummary:
    if not traces:
        return MetricsSummary(
            total_traces=0,
            error_rate_pct=0.0,
            p50_ms=0.0,
            p95_ms=0.0,
            p99_ms=0.0,
            total_tokens=0,
            total_cost_usd=0.0,
            anomaly_count=0,
        )

    durations = [t.total_duration_ms for t in traces]
    errors = sum(1 for t in traces if t.status != "OK")
    return MetricsSummary(
        total_traces=len(traces),
        error_rate_pct=round((errors / len(traces)) * 100, 1),
        p50_ms=compute_percentile(durations, 50),
        p95_ms=compute_percentile(durations, 95),
        p99_ms=compute_percentile(durations, 99),
        total_tokens=sum(t.total_tokens for t in traces),
        total_cost_usd=round(sum(t.total_cost_usd for t in traces), 5),
        anomaly_count=sum(len(t.anomalies) for t in traces),
    )
