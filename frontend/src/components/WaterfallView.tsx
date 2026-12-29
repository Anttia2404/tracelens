import { AlertTriangle, ArrowDown, Flame, Layers } from 'lucide-react'
import { useMemo } from 'react'
import type { AnalyzedTrace, SpanKind, SpanModel } from '../types/trace'

interface WaterfallViewProps {
  trace: AnalyzedTrace
  selectedSpanId: string | null
  onSelectSpan: (span: SpanModel) => void
  highlightCriticalPath: boolean
  onToggleCriticalPath: () => void
}

const KIND_STYLE: Record<SpanKind, { bar: string; badge: string }> = {
  HTTP: {
    bar: 'bg-[#4B5966]',
    badge: 'bg-[#4B5966] text-white border-[#4B5966]',
  },
  LLM: {
    bar: 'bg-[#F39221]',
    badge: 'bg-[#F39221] text-white border-[#F39221]',
  },
  RETRIEVAL: {
    bar: 'bg-[#6E7F91]',
    badge: 'bg-[#EDF2F7] text-[#3B4856] border-[#CBD5E1]',
  },
  DB: {
    bar: 'bg-[#3C7A89]',
    badge: 'bg-[#E6F4F7] text-[#285E6B] border-[#B2DCE6]',
  },
  CACHE: {
    bar: 'bg-[#8FA0B0]',
    badge: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  },
  QUEUE: {
    bar: 'bg-[#D97706]',
    badge: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  INTERNAL: {
    bar: 'bg-[#9AA5B1]',
    badge: 'bg-[#F8FAFC] text-[#64748B] border-[#DDE3EA]',
  },
}

interface TreeRow {
  span: SpanModel
  depth: number
}

function buildOrderedTree(spans: SpanModel[]): TreeRow[] {
  const byId = new Map(spans.map((s) => [s.span_id, s]))
  const children = new Map<string, SpanModel[]>()
  const roots: SpanModel[] = []

  for (const sp of spans) {
    if (sp.parent_span_id && byId.has(sp.parent_span_id)) {
      const arr = children.get(sp.parent_span_id) ?? []
      arr.push(sp)
      children.set(sp.parent_span_id, arr)
    } else {
      roots.push(sp)
    }
  }

  for (const list of children.values()) list.sort((a, b) => a.start_ms - b.start_ms)
  roots.sort((a, b) => a.start_ms - b.start_ms)

  const rows: TreeRow[] = []
  const dfs = (node: SpanModel, depth: number) => {
    rows.push({ span: node, depth })
    for (const kid of children.get(node.span_id) ?? []) dfs(kid, depth + 1)
  }
  for (const root of roots) dfs(root, 0)
  return rows
}

export function WaterfallView({
  trace,
  selectedSpanId,
  onSelectSpan,
  highlightCriticalPath,
  onToggleCriticalPath,
}: WaterfallViewProps) {
  const rows = useMemo(() => buildOrderedTree(trace.spans), [trace.spans])
  const criticalSet = useMemo(
    () => new Set(trace.critical_path_span_ids),
    [trace.critical_path_span_ids],
  )
  const anomalySpanSet = useMemo(() => {
    const s = new Set<string>()
    for (const a of trace.anomalies) {
      for (const id of a.affected_span_ids) s.add(id)
    }
    return s
  }, [trace.anomalies])

  const totalMs = Math.max(1, trace.total_duration_ms)
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="ux-card flex flex-col overflow-hidden rounded-lg">
      {/* UXFlowcharts Two-Tone Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#4B5966] px-4 py-2.5 text-white">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#F39221]" />
          <span className="font-display text-[12px] font-bold uppercase tracking-[0.12em]">
            Execution Waterfall ({trace.span_count} Spans)
          </span>
          <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[10px] text-white/85">
            {trace.trace_id}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleCriticalPath}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            highlightCriticalPath
              ? 'bg-[#F39221] text-white'
              : 'bg-white/12 text-white/80 hover:bg-white/20'
          }`}
        >
          <Flame className="h-3 w-3" />
          <span>Critical Path ({trace.critical_path_span_ids.length})</span>
        </button>
      </div>
      <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
        <ArrowDown className="h-3 w-3 stroke-[3]" />
      </div>

      {/* Time Ruler */}
      <div className="grid grid-cols-12 border-b border-[#DDE3EA] bg-[#F4F6F9] px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B7A89]">
        <div className="col-span-5">Service / Span Node</div>
        <div className="col-span-7 flex justify-between font-mono text-[10px]">
          {ticks.map((t) => (
            <span key={t}>{Math.round(totalMs * t)}ms</span>
          ))}
        </div>
      </div>

      {/* Wireframe Waterfall Rows */}
      <div className="divide-y divide-[#E8EDF2]">
        {rows.map(({ span, depth }) => {
          const isSelected = span.span_id === selectedSpanId
          const isCritical = criticalSet.has(span.span_id)
          const hasAnomaly = anomalySpanSet.has(span.span_id)
          const style = KIND_STYLE[span.kind]
          const leftPct = Math.min(98.5, (span.start_ms / totalMs) * 100)
          const widthPct = Math.max(1.8, (span.duration_ms / totalMs) * 100)
          const isError = span.status !== 'OK'

          return (
            <button
              key={span.span_id}
              type="button"
              onClick={() => onSelectSpan(span)}
              className={`grid w-full cursor-pointer grid-cols-12 items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                isSelected
                  ? 'bg-[#FFF7ED] shadow-[inset_3px_0_0_#F39221]'
                  : 'bg-white hover:bg-[#F7F9FB]'
              } ${
                highlightCriticalPath && !isCritical ? 'opacity-45' : 'opacity-100'
              }`}
            >
              {/* Left Tree Info */}
              <div
                className="col-span-5 flex items-center gap-2 overflow-hidden"
                style={{ paddingLeft: `${depth * 14}px` }}
              >
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${style.badge}`}
                >
                  {span.kind}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-[#3B4856]">
                      {span.operation}
                    </span>
                    {hasAnomaly && (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F39221]" />
                    )}
                  </div>
                  <div className="truncate text-[11px] text-[#7B8A99]">
                    {span.service}
                    {span.tokens_in > 0 && (
                      <span className="ml-1.5 font-semibold text-[#D97706]">
                        · {span.tokens_in.toLocaleString()} tok
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Wireframe Timeline Track */}
              <div className="relative col-span-7 h-7 rounded border border-[#E2E8F0] bg-[#F8FAFC]">
                <div className="pointer-events-none absolute inset-0 flex justify-between px-px">
                  {ticks.map((t) => (
                    <span key={t} className="h-full w-px bg-[#E2E8F0]" />
                  ))}
                </div>

                <div
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.min(100 - leftPct, widthPct)}%`,
                  }}
                  className={`absolute top-1.5 h-3.5 rounded-sm transition-all ${
                    isError ? 'bg-[#D94848]' : style.bar
                  } ${
                    highlightCriticalPath && isCritical
                      ? 'ring-2 ring-[#F39221] ring-offset-1 ring-offset-[#F8FAFC]'
                      : ''
                  }`}
                />

                <span className="tabular-nums pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white/95 px-1.5 font-mono text-[10px] font-bold text-[#3B4856] shadow-xs">
                  {span.duration_ms}ms
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
