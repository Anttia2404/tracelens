import type {
  AnalyzedTrace,
  ReplayConfig,
  ReplayResult,
  SpanDiffItem,
  SpanModel,
} from '../types/trace'

const MODEL_MULTIPLIERS = {
  pro: { latency: 1.0, cost: 1.0, label: 'Pro Tier (Baseline)' },
  flash: { latency: 0.46, cost: 0.24, label: 'Flash Tier (-54% lat, -76% cost)' },
  mini: { latency: 0.32, cost: 0.12, label: 'Mini Edge (-68% lat, -88% cost)' },
}

export function simulateReplayLocal(
  trace: AnalyzedTrace,
  config: ReplayConfig,
): ReplayResult {
  const replayed: SpanModel[] = []
  const diffs: SpanDiffItem[] = []

  const dbParentCounts = new Map<string, number>()
  for (const sp of trace.spans) {
    if (sp.kind === 'DB' && sp.parent_span_id) {
      dbParentCounts.set(
        sp.parent_span_id,
        (dbParentCounts.get(sp.parent_span_id) ?? 0) + 1,
      )
    }
  }

  const seenBatched = new Set<string>()
  const tier = MODEL_MULTIPLIERS[config.llm_model_tier]
  const topkRatio = Math.max(0.35, Math.min(1.35, config.rag_top_k / 6))

  let totalSavedMs = 0

  for (const sp of trace.spans) {
    const clone: SpanModel = { ...sp, attributes: { ...sp.attributes }, events: [...sp.events] }
    let note = 'Unchanged'

    if (sp.kind === 'LLM') {
      if (config.enable_semantic_cache) {
        clone.duration_ms = Number(Math.min(sp.duration_ms, 24).toFixed(1))
        clone.cost_usd = 0
        clone.tokens_out = 0
        note = 'Semantic Cache HIT (bypassed LLM inference)'
      } else {
        clone.duration_ms = Number(
          (sp.duration_ms * tier.latency * (0.55 + 0.45 * topkRatio)).toFixed(1),
        )
        clone.tokens_in = Math.round(sp.tokens_in * topkRatio)
        clone.cost_usd = Number((sp.cost_usd * tier.cost * topkRatio).toFixed(6))
        note = `${tier.label} · top_k=${config.rag_top_k}`
      }
    } else if (sp.kind === 'RETRIEVAL') {
      if (config.enable_semantic_cache) {
        clone.duration_ms = Number((sp.duration_ms * 0.2).toFixed(1))
        note = 'Served via semantic cache lookup'
      } else if (config.enable_parallel_retrieval) {
        clone.duration_ms = Number(
          (sp.duration_ms * 0.58 * (0.75 + 0.25 * topkRatio)).toFixed(1),
        )
        note = `Parallel hybrid ES + Vector (top_k=${config.rag_top_k})`
      } else {
        clone.duration_ms = Number(
          (sp.duration_ms * (0.75 + 0.25 * topkRatio)).toFixed(1),
        )
        note = `Adjusted retrieval top_k=${config.rag_top_k}`
      }
    } else if (
      sp.kind === 'DB' &&
      config.batch_db_queries &&
      sp.parent_span_id &&
      (dbParentCounts.get(sp.parent_span_id) ?? 0) >= 4
    ) {
      if (!seenBatched.has(sp.parent_span_id)) {
        seenBatched.add(sp.parent_span_id)
        clone.duration_ms = Number((sp.duration_ms * 1.25).toFixed(1))
        clone.operation = `BATCH ${sp.operation} (WHERE id IN (...))`
        note = `Collapsed ${dbParentCounts.get(sp.parent_span_id)} N+1 queries into 1 batch`
      } else {
        clone.duration_ms = 0
        note = 'Eliminated by DB query batching'
      }
    }

    const delta = Number((clone.duration_ms - sp.duration_ms).toFixed(1))
    if (delta < 0 && sp.parent_span_id !== null) {
      totalSavedMs += Math.abs(delta)
    }

    replayed.push(clone)
    if (delta !== 0 || clone.cost_usd !== sp.cost_usd) {
      diffs.push({
        span_id: sp.span_id,
        operation: sp.operation,
        kind: sp.kind,
        before_ms: Number(sp.duration_ms.toFixed(1)),
        after_ms: Number(clone.duration_ms.toFixed(1)),
        delta_ms: delta,
        before_cost_usd: Number(sp.cost_usd.toFixed(6)),
        after_cost_usd: Number(clone.cost_usd.toFixed(6)),
        note,
      })
    }
  }

  const beforeTotal = trace.total_duration_ms
  const afterTotal = Number(Math.max(42, beforeTotal - totalSavedMs * 0.88).toFixed(1))
  for (const sp of replayed) {
    if (sp.parent_span_id === null) sp.duration_ms = afterTotal
  }

  const latencySaved = Number((beforeTotal - afterTotal).toFixed(1))
  const latencySavedPct =
    beforeTotal > 0 ? Number(((latencySaved / beforeTotal) * 100).toFixed(1)) : 0

  const beforeCost = Number(trace.total_cost_usd.toFixed(6))
  const afterCost = Number(
    replayed.reduce((sum, s) => sum + s.cost_usd, 0).toFixed(6),
  )
  const costSavedPct =
    beforeCost > 0
      ? Number((((beforeCost - afterCost) / beforeCost) * 100).toFixed(1))
      : 0

  return {
    trace_id: trace.trace_id,
    config,
    before_duration_ms: beforeTotal,
    after_duration_ms: afterTotal,
    latency_saved_ms: latencySaved,
    latency_saved_pct: latencySavedPct,
    before_cost_usd: beforeCost,
    after_cost_usd: afterCost,
    cost_saved_pct: costSavedPct,
    replayed_spans: replayed,
    diffs,
  }
}
