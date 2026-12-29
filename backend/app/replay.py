from __future__ import annotations

from collections import defaultdict
from .models import AnalyzedTrace, ReplayConfig, ReplayResult, SpanDiffItem, SpanModel

MODEL_MULTIPLIERS = {
    "pro": {"latency": 1.0, "cost": 1.0, "label": "Pro Tier (Baseline)"},
    "flash": {"latency": 0.46, "cost": 0.24, "label": "Flash Tier (-54% latency, -76% cost)"},
    "mini": {"latency": 0.32, "cost": 0.12, "label": "Mini Edge Tier (-68% latency, -88% cost)"},
}


def simulate_replay(trace: AnalyzedTrace, config: ReplayConfig) -> ReplayResult:
    """
    Deterministic What-If Replay Engine.
    Applies real systems & LLM optimization levers to a recorded trace and
    recomputes span durations, costs, and end-to-end latency deltas.
    """
    replayed: list[SpanModel] = []
    diffs: list[SpanDiffItem] = []

    db_parent_counts: dict[str, int] = defaultdict(int)
    for sp in trace.spans:
        if sp.kind == "DB" and sp.parent_span_id:
            db_parent_counts[sp.parent_span_id] += 1

    seen_batched_parent: set[str] = set()
    tier = MODEL_MULTIPLIERS[config.llm_model_tier]
    topk_ratio = max(0.35, min(1.35, config.rag_top_k / 6.0))

    total_saved_ms = 0.0

    for sp in trace.spans:
        clone = sp.model_copy(deep=True)
        note = "Unchanged"

        if sp.kind == "LLM":
            if config.enable_semantic_cache:
                clone.duration_ms = round(min(sp.duration_ms, 24.0), 1)
                clone.cost_usd = 0.0
                clone.tokens_out = 0
                note = "Semantic Cache HIT (bypassed LLM inference)"
            else:
                clone.duration_ms = round(sp.duration_ms * tier["latency"] * (0.55 + 0.45 * topk_ratio), 1)
                clone.tokens_in = int(round(sp.tokens_in * topk_ratio))
                clone.cost_usd = round(sp.cost_usd * tier["cost"] * topk_ratio, 6)
                note = f"{tier['label']} · top_k={config.rag_top_k}"

        elif sp.kind == "RETRIEVAL":
            if config.enable_semantic_cache:
                clone.duration_ms = round(sp.duration_ms * 0.2, 1)
                note = "Served via semantic cache lookup"
            elif config.enable_parallel_retrieval:
                clone.duration_ms = round(sp.duration_ms * 0.58 * (0.75 + 0.25 * topk_ratio), 1)
                note = f"Parallel hybrid ES+Vector (top_k={config.rag_top_k})"
            else:
                clone.duration_ms = round(sp.duration_ms * (0.75 + 0.25 * topk_ratio), 1)
                note = f"Adjusted retrieval top_k={config.rag_top_k}"

        elif sp.kind == "DB" and config.batch_db_queries and sp.parent_span_id and db_parent_counts[sp.parent_span_id] >= 4:
            if sp.parent_span_id not in seen_batched_parent:
                seen_batched_parent.add(sp.parent_span_id)
                clone.duration_ms = round(sp.duration_ms * 1.25, 1)
                clone.operation = f"BATCH {sp.operation} (WHERE id IN (...))"
                note = f"Collapsed {db_parent_counts[sp.parent_span_id]} N+1 queries into 1 batch"
            else:
                clone.duration_ms = 0.0
                note = "Eliminated by DB query batching"

        delta = round(clone.duration_ms - sp.duration_ms, 1)
        if delta < 0 and sp.parent_span_id is not None:
            total_saved_ms += abs(delta)

        replayed.append(clone)
        if delta != 0 or clone.cost_usd != sp.cost_usd:
            diffs.append(
                SpanDiffItem(
                    span_id=sp.span_id,
                    operation=sp.operation,
                    kind=sp.kind,
                    before_ms=round(sp.duration_ms, 1),
                    after_ms=round(clone.duration_ms, 1),
                    delta_ms=delta,
                    before_cost_usd=round(sp.cost_usd, 6),
                    after_cost_usd=round(clone.cost_usd, 6),
                    note=note,
                )
            )

    # Adjust root span duration proportionally without going below realistic network overhead
    before_total = trace.total_duration_ms
    after_total = round(max(42.0, before_total - total_saved_ms * 0.88), 1)
    for sp in replayed:
        if sp.parent_span_id is None:
            sp.duration_ms = after_total

    latency_saved = round(before_total - after_total, 1)
    latency_saved_pct = round((latency_saved / before_total) * 100, 1) if before_total > 0 else 0.0

    before_cost = round(trace.total_cost_usd, 6)
    after_cost = round(sum(s.cost_usd for s in replayed), 6)
    cost_saved_pct = round(((before_cost - after_cost) / before_cost) * 100, 1) if before_cost > 0 else 0.0

    return ReplayResult(
        trace_id=trace.trace_id,
        config=config,
        before_duration_ms=before_total,
        after_duration_ms=after_total,
        latency_saved_ms=latency_saved,
        latency_saved_pct=latency_saved_pct,
        before_cost_usd=before_cost,
        after_cost_usd=after_cost,
        cost_saved_pct=cost_saved_pct,
        replayed_spans=replayed,
        diffs=diffs,
    )
