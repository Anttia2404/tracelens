import type {
  AnalyzedTrace,
  AnomalyFinding,
  MetricsSummary,
  SpanModel,
  SpanStatus,
  TraceIngestPayload,
} from '../types/trace'

export function computePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const ordered = [...values].sort((a, b) => a - b)
  if (ordered.length === 1) return Number(ordered[0].toFixed(1))
  const k = (ordered.length - 1) * (p / 100)
  const f = Math.floor(k)
  const c = Math.ceil(k)
  if (f === c) return Number(ordered[Math.trunc(k)].toFixed(1))
  return Number((ordered[f] * (c - k) + ordered[c] * (k - f)).toFixed(1))
}

export function computeSelfTimes(spans: SpanModel[]): Record<string, number> {
  const childrenMap = new Map<string, SpanModel[]>()
  for (const sp of spans) {
    if (sp.parent_span_id) {
      const list = childrenMap.get(sp.parent_span_id) ?? []
      list.push(sp)
      childrenMap.set(sp.parent_span_id, list)
    }
  }

  const result: Record<string, number> = {}
  for (const sp of spans) {
    const kids = childrenMap.get(sp.span_id) ?? []
    if (kids.length === 0) {
      result[sp.span_id] = Number(sp.duration_ms.toFixed(1))
      continue
    }

    const intervals = kids
      .filter((c) => c.duration_ms > 0)
      .map(
        (c) =>
          [
            Math.max(sp.start_ms, c.start_ms),
            Math.min(sp.start_ms + sp.duration_ms, c.start_ms + c.duration_ms),
          ] as [number, number],
      )
      .sort((a, b) => a[0] - b[0])

    let merged = 0
    let curS = -1
    let curE = -1
    for (const [s, e] of intervals) {
      if (e <= s) continue
      if (curS < 0) {
        curS = s
        curE = e
      } else if (s <= curE) {
        curE = Math.max(curE, e)
      } else {
        merged += curE - curS
        curS = s
        curE = e
      }
    }
    if (curS >= 0) merged += curE - curS
    result[sp.span_id] = Number(Math.max(0, sp.duration_ms - merged).toFixed(1))
  }
  return result
}

export function computeCriticalPath(spans: SpanModel[]): string[] {
  if (spans.length === 0) return []
  const byId = new Map(spans.map((s) => [s.span_id, s]))
  const childrenMap = new Map<string, SpanModel[]>()
  const roots: SpanModel[] = []

  for (const sp of spans) {
    if (sp.parent_span_id && byId.has(sp.parent_span_id)) {
      const list = childrenMap.get(sp.parent_span_id) ?? []
      list.push(sp)
      childrenMap.set(sp.parent_span_id, list)
    } else {
      roots.push(sp)
    }
  }

  const root = roots.reduce((a, b) =>
    a.start_ms + a.duration_ms >= b.start_ms + b.duration_ms ? a : b,
  )
  const critical: string[] = []

  const walk = (node: SpanModel) => {
    critical.push(node.span_id)
    const kids = childrenMap.get(node.span_id) ?? []
    if (kids.length === 0) return

    const sorted = [...kids].sort(
      (a, b) => b.start_ms + b.duration_ms - (a.start_ms + a.duration_ms),
    )
    const chain: SpanModel[] = [sorted[0]]
    let cursorStart = sorted[0].start_ms
    for (const candidate of sorted.slice(1)) {
      const candEnd = candidate.start_ms + candidate.duration_ms
      if (candEnd <= cursorStart + 5) {
        chain.push(candidate)
        cursorStart = candidate.start_ms
      }
    }
    for (const item of chain.reverse()) {
      walk(item)
    }
  }

  walk(root)
  return critical
}

export function detectAnomalies(
  spans: SpanModel[],
  totalDurationMs: number,
): AnomalyFinding[] {
  const findings: AnomalyFinding[] = []

  const dbByParent = new Map<string, SpanModel[]>()
  for (const sp of spans) {
    if (sp.kind === 'DB' && sp.parent_span_id) {
      const arr = dbByParent.get(sp.parent_span_id) ?? []
      arr.push(sp)
      dbByParent.set(sp.parent_span_id, arr)
    }
  }

  for (const [parentId, dbSpans] of dbByParent.entries()) {
    if (dbSpans.length >= 4) {
      const totalDb = dbSpans.reduce((acc, s) => acc + s.duration_ms, 0).toFixed(1)
      findings.push({
        code: 'N_PLUS_ONE_DB',
        severity: 'high',
        title: `N+1 Query Pattern (${dbSpans.length} sequential DB calls)`,
        detail: `Parent span ${parentId} issued ${dbSpans.length} sequential DB queries (${totalDb}ms). Batch with WHERE IN / JOIN.`,
        affected_span_ids: dbSpans.map((s) => s.span_id),
      })
    }
  }

  const bloated = spans.filter((s) => s.kind === 'LLM' && s.tokens_in >= 3500)
  if (bloated.length > 0) {
    const maxTok = Math.max(...bloated.map((s) => s.tokens_in))
    findings.push({
      code: 'LLM_TOKEN_BLOAT',
      severity: 'medium',
      title: `LLM Context Bloat (${maxTok.toLocaleString()} input tokens)`,
      detail:
        'Excessive retrieved chunks inflate TTFT latency and token spend. Reduce top_k or enable semantic cache.',
      affected_span_ids: bloated.map((s) => s.span_id),
    })
  }

  const errs = spans.filter((s) => s.status !== 'OK')
  if (errs.length > 0) {
    const origin = errs[errs.length - 1]
    findings.push({
      code: 'ERROR_CASCADE',
      severity: 'high',
      title: `${errs.length} Failing / Timed-out Span(s)`,
      detail: `Failure originated in ${origin.service}:${origin.operation} (${origin.status}).`,
      affected_span_ids: errs.map((s) => s.span_id),
    })
  }

  if (totalDurationMs > 500) {
    const selfTimes = computeSelfTimes(spans)
    for (const sp of spans) {
      const st = selfTimes[sp.span_id] ?? 0
      if (st / totalDurationMs >= 0.55) {
        const pct = Math.round((st / totalDurationMs) * 100)
        findings.push({
          code: 'BOTTLENECK_SPAN',
          severity: 'medium',
          title: `Single Bottleneck Span (${pct}% of trace)`,
          detail: `${sp.service} · ${sp.operation} consumes ${st}ms exclusive self-time.`,
          affected_span_ids: [sp.span_id],
        })
      }
    }
  }

  return findings
}

export function analyzeTrace(raw: TraceIngestPayload): AnalyzedTrace {
  const spans = raw.spans
  if (spans.length === 0) {
    return {
      ...raw,
      status: 'OK',
      total_duration_ms: 0,
      total_tokens: 0,
      total_cost_usd: 0,
      span_count: 0,
      critical_path_span_ids: [],
      self_time_by_span: {},
      anomalies: [],
    }
  }

  const minStart = Math.min(...spans.map((s) => s.start_ms))
  const maxEnd = Math.max(...spans.map((s) => s.start_ms + s.duration_ms))
  const totalDuration = Number((maxEnd - minStart).toFixed(1))
  const totalTokens = spans.reduce((sum, s) => sum + s.tokens_in + s.tokens_out, 0)
  const totalCost = Number(
    spans.reduce((sum, s) => sum + s.cost_usd, 0).toFixed(6),
  )

  let status: SpanStatus = 'OK'
  if (spans.some((s) => s.status === 'TIMEOUT')) status = 'TIMEOUT'
  else if (spans.some((s) => s.status === 'ERROR')) status = 'ERROR'

  return {
    ...raw,
    status,
    total_duration_ms: totalDuration,
    total_tokens: totalTokens,
    total_cost_usd: totalCost,
    span_count: spans.length,
    critical_path_span_ids: computeCriticalPath(spans),
    self_time_by_span: computeSelfTimes(spans),
    anomalies: detectAnomalies(spans, totalDuration),
  }
}

export function summarizeMetrics(traces: AnalyzedTrace[]): MetricsSummary {
  if (traces.length === 0) {
    return {
      total_traces: 0,
      error_rate_pct: 0,
      p50_ms: 0,
      p95_ms: 0,
      p99_ms: 0,
      total_tokens: 0,
      total_cost_usd: 0,
      anomaly_count: 0,
    }
  }

  const durations = traces.map((t) => t.total_duration_ms)
  const errors = traces.filter((t) => t.status !== 'OK').length
  return {
    total_traces: traces.length,
    error_rate_pct: Number(((errors / traces.length) * 100).toFixed(1)),
    p50_ms: computePercentile(durations, 50),
    p95_ms: computePercentile(durations, 95),
    p99_ms: computePercentile(durations, 99),
    total_tokens: traces.reduce((s, t) => s + t.total_tokens, 0),
    total_cost_usd: Number(
      traces.reduce((s, t) => s + t.total_cost_usd, 0).toFixed(5),
    ),
    anomaly_count: traces.reduce((s, t) => s + t.anomalies.length, 0),
  }
}
