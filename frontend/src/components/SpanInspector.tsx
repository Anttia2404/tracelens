import { ArrowDown, Clock, Coins, Cpu, Flame, Tag } from 'lucide-react'
import type { AnalyzedTrace, SpanModel } from '../types/trace'

interface SpanInspectorProps {
  trace: AnalyzedTrace
  span: SpanModel | null
}

export function SpanInspector({ trace, span }: SpanInspectorProps) {
  if (!span) {
    return (
      <div className="ux-card overflow-hidden rounded-lg">
        <div className="bg-[#4B5966] px-4 py-3 text-center text-xs font-extrabold uppercase tracking-[0.1em] text-white">
          Span Inspector
        </div>
        <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
          <ArrowDown className="h-3 w-3 stroke-[3]" />
        </div>
        <div className="p-8 text-center font-mono text-xs text-[#7B8A99]">
          Select any span card in the waterfall to inspect latency, self-time, tokens, and attributes.
        </div>
      </div>
    )
  }

  const selfTime = trace.self_time_by_span[span.span_id] ?? span.duration_ms
  const pctOfTrace =
    trace.total_duration_ms > 0
      ? Math.round((span.duration_ms / trace.total_duration_ms) * 100)
      : 0
  const isCritical = trace.critical_path_span_ids.includes(span.span_id)

  return (
    <div className="ux-card overflow-hidden rounded-lg">
      {/* UXFlowcharts Header */}
      <div className="flex items-center justify-between bg-[#4B5966] px-4 py-2.5 text-white">
        <span className="font-display text-[12px] font-bold uppercase tracking-[0.12em]">
          Span Inspector
        </span>
        <span
          className={`rounded px-2 py-0.5 font-mono text-[9.5px] font-bold ${
            span.status === 'OK'
              ? 'bg-white/15 text-white'
              : 'bg-[#D94848] text-white'
          }`}
        >
          {span.status}
        </span>
      </div>
      <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
        <ArrowDown className="h-3 w-3 stroke-[3]" />
      </div>

      <div className="space-y-4 p-4">
        {/* Identity Block */}
        <div className="border-b border-[#E6EBF1] pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded bg-[#F1F4F8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#4B5966]">
              {span.service} · {span.kind}
            </span>
            {isCritical && (
              <span className="inline-flex items-center gap-1 rounded bg-[#FFF4E5] px-2 py-0.5 font-mono text-[9.5px] font-extrabold text-[#D97706]">
                <Flame className="h-3 w-3" /> CRITICAL
              </span>
            )}
          </div>
          <h3 className="mt-2 break-all font-mono text-xs font-extrabold text-[#3B4856]">
            {span.operation}
          </h3>
          <div className="mt-0.5 font-mono text-[10px] text-[#8A97A4]">
            {span.span_id} ← {span.parent_span_id ?? 'root'}
          </div>
        </div>

        {/* 2 Metric Wireframe Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[#DDE3EA] bg-[#F8FAFC] p-3">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase text-[#7B8A99]">
              <Clock className="h-3 w-3 text-[#F39221]" /> Duration
            </div>
            <div className="font-display tabular-nums mt-1 text-xl font-bold text-[#3B4856]">
              {span.duration_ms}ms
            </div>
            <div className="mt-0.5 text-[11px] text-[#6B7A89]">
              Self: <strong className="font-mono">{selfTime}ms</strong> ({pctOfTrace}%)
            </div>
          </div>

          <div className="rounded-md border border-[#3F4C58] bg-[#4B5966] p-3 text-white">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase text-white/75">
              <Coins className="h-3 w-3 text-[#F39221]" /> Cost
            </div>
            <div className="font-display tabular-nums mt-1 text-xl font-bold">
              ${span.cost_usd.toFixed(4)}
            </div>
            <div className="mt-0.5 text-[11px] text-white/75">
              {span.tokens_in.toLocaleString()} in · {span.tokens_out} out
            </div>
          </div>
        </div>

        {/* Attributes */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#6B7A89]">
            <Tag className="h-3 w-3 text-[#F39221]" /> Attributes
          </div>
          {Object.keys(span.attributes).length === 0 ? (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] text-[#8A97A4]">
              No custom attributes attached.
            </div>
          ) : (
            <div className="divide-y divide-[#E6EBF1] rounded-md border border-[#DDE3EA] bg-[#FAFBFC]">
              {Object.entries(span.attributes).map(([key, val]) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-2 px-3 py-2 font-mono text-[10.5px]"
                >
                  <span className="shrink-0 font-semibold text-[#6B7A89]">{key}</span>
                  <span className="break-all text-right font-bold text-[#3B4856]">
                    {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Timeline Events */}
        {span.events.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#6B7A89]">
              <Cpu className="h-3 w-3 text-[#F39221]" /> Events
            </div>
            <div className="space-y-2">
              {span.events.map((ev, idx) => (
                <div
                  key={idx}
                  className="rounded-md border-l-3 border border-[#DDE3EA] border-l-[#F39221] bg-[#FFFDF9] p-2.5 font-mono text-[10.5px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#3B4856]">{ev.name}</span>
                    <span className="text-[10px] font-semibold text-[#F39221]">
                      +{ev.timestamp_ms}ms
                    </span>
                  </div>
                  {ev.detail && (
                    <div className="mt-0.5 text-[#6B7A89]">{ev.detail}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
