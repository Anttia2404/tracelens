export type SpanKind =
  | 'HTTP'
  | 'DB'
  | 'LLM'
  | 'RETRIEVAL'
  | 'CACHE'
  | 'QUEUE'
  | 'INTERNAL'

export type SpanStatus = 'OK' | 'ERROR' | 'TIMEOUT'

export interface SpanEvent {
  timestamp_ms: number
  name: string
  detail: string
}

export interface SpanModel {
  span_id: string
  parent_span_id: string | null
  trace_id: string
  service: string
  operation: string
  kind: SpanKind
  start_ms: number
  duration_ms: number
  status: SpanStatus
  tokens_in: number
  tokens_out: number
  cost_usd: number
  attributes: Record<string, unknown>
  events: SpanEvent[]
}

export interface TraceIngestPayload {
  trace_id: string
  name: string
  root_service: string
  environment: string
  timestamp: string
  spans: SpanModel[]
}

export interface AnomalyFinding {
  code: string
  severity: 'high' | 'medium' | 'low'
  title: string
  detail: string
  affected_span_ids: string[]
}

export interface AnalyzedTrace {
  trace_id: string
  name: string
  root_service: string
  environment: string
  timestamp: string
  status: SpanStatus
  total_duration_ms: number
  total_tokens: number
  total_cost_usd: number
  span_count: number
  critical_path_span_ids: string[]
  self_time_by_span: Record<string, number>
  anomalies: AnomalyFinding[]
  spans: SpanModel[]
}

export interface ReplayConfig {
  enable_semantic_cache: boolean
  batch_db_queries: boolean
  llm_model_tier: 'pro' | 'flash' | 'mini'
  rag_top_k: number
  enable_parallel_retrieval: boolean
}

export interface SpanDiffItem {
  span_id: string
  operation: string
  kind: SpanKind
  before_ms: number
  after_ms: number
  delta_ms: number
  before_cost_usd: number
  after_cost_usd: number
  note: string
}

export interface ReplayResult {
  trace_id: string
  config: ReplayConfig
  before_duration_ms: number
  after_duration_ms: number
  latency_saved_ms: number
  latency_saved_pct: number
  before_cost_usd: number
  after_cost_usd: number
  cost_saved_pct: number
  replayed_spans: SpanModel[]
  diffs: SpanDiffItem[]
}

export interface MetricsSummary {
  total_traces: number
  error_rate_pct: number
  p50_ms: number
  p95_ms: number
  p99_ms: number
  total_tokens: number
  total_cost_usd: number
  anomaly_count: number
}
