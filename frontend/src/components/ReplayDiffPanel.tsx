import { ArrowDown, ArrowDownRight, FlaskConical, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { runReplay, type CollectorMode } from '../services/api'
import type { AnalyzedTrace, ReplayConfig, ReplayResult } from '../types/trace'

interface ReplayDiffPanelProps {
  mode: CollectorMode
  trace: AnalyzedTrace
}

const DEFAULT_CONFIG: ReplayConfig = {
  enable_semantic_cache: false,
  batch_db_queries: true,
  llm_model_tier: 'flash',
  rag_top_k: 4,
  enable_parallel_retrieval: true,
}

export function ReplayDiffPanel({ mode, trace }: ReplayDiffPanelProps) {
  const [config, setConfig] = useState<ReplayConfig>(DEFAULT_CONFIG)
  const [result, setResult] = useState<ReplayResult | null>(null)

  useEffect(() => {
    let active = true
    runReplay(mode, trace, config).then((res) => {
      if (active) setResult(res)
    })
    return () => {
      active = false
    }
  }, [mode, trace, config])

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Experiment Controls Column */}
      <div className="ux-card overflow-hidden rounded-lg lg:col-span-5">
        <div className="flex items-center justify-between bg-[#4B5966] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#F39221]" />
            <span className="font-display text-[12px] font-bold uppercase tracking-[0.12em]">
              Replay Levers
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConfig(DEFAULT_CONFIG)}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/12 px-2 py-0.5 font-mono text-[10px] font-bold text-white hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>
        <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
          <ArrowDown className="h-3 w-3 stroke-[3]" />
        </div>

        <div className="space-y-4 p-5">
          {/* Model Tier */}
          <div>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#6B7A89]">
              LLM Inference Tier
            </label>
            <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-md border border-[#DDE3EA] bg-[#F4F6F9] p-1">
              {(
                [
                  { id: 'pro', label: 'Pro (Base)' },
                  { id: 'flash', label: 'Flash' },
                  { id: 'mini', label: 'Mini Edge' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, llm_model_tier: t.id }))}
                  className={`cursor-pointer rounded py-1.5 font-mono text-[11px] font-bold transition-colors ${
                    config.llm_model_tier === t.id
                      ? 'bg-[#4B5966] text-white shadow-xs'
                      : 'text-[#6B7A89] hover:text-[#3B4856]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* RAG top_k slider */}
          <div className="rounded-md border border-[#DDE3EA] bg-[#F8FAFC] p-3.5">
            <div className="flex justify-between font-mono text-xs">
              <span className="font-semibold text-[#4B5966]">
                RAG Context Chunks (top_k)
              </span>
              <span className="font-extrabold text-[#F39221]">
                {config.rag_top_k} chunks
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={config.rag_top_k}
              onChange={(e) =>
                setConfig((c) => ({ ...c, rag_top_k: Number(e.target.value) }))
              }
              aria-label="RAG top_k chunks"
              className="mt-2.5 w-full accent-[#F39221]"
            />
          </div>

          {/* Wireframe Switches */}
          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'enable_semantic_cache',
                  label: 'Enable Semantic Cache (Redis)',
                  desc: 'Bypass LLM inference on high-similarity queries',
                },
                {
                  key: 'batch_db_queries',
                  label: 'Collapse N+1 DB Queries (WHERE IN)',
                  desc: 'Replace sequential ORM loops with 1 batched query',
                },
                {
                  key: 'enable_parallel_retrieval',
                  label: 'Parallel ES + Vector Retrieval',
                  desc: 'Execute BM25 & dense reranking concurrently',
                },
              ] as const
            ).map((opt) => {
              const on = config[opt.key]
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, [opt.key]: !c[opt.key] }))}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-md border p-3 text-left transition-all ${
                    on
                      ? 'border-[#F39221] bg-[#FFF8F0]'
                      : 'border-[#DDE3EA] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#3B4856]">
                      {opt.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#7B8A99]">
                      {opt.desc}
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      on ? 'bg-[#F39221]' : 'bg-[#CBD2D9]'
                    }`}
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                        on ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Right Diff Results Column */}
      <div className="ux-card overflow-hidden rounded-lg lg:col-span-7">
        <div className="flex items-center justify-between bg-[#4B5966] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#F39221]" />
            <span className="font-display text-[12px] font-bold uppercase tracking-[0.12em]">
              Before vs. Replayed Impact
            </span>
          </div>
          <span className="font-mono text-[10px] text-white/75">
            {trace.trace_id}
          </span>
        </div>
        <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
          <ArrowDown className="h-3 w-3 stroke-[3]" />
        </div>

        <div className="space-y-4 p-5">
          {result && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-md border border-[#3F4C58] bg-[#4B5966] p-4 text-white">
                  <div className="font-mono text-[10px] font-bold uppercase text-white/70">
                    Latency Delta
                  </div>
                  <div className="font-display tabular-nums mt-1.5 text-3xl font-bold text-white">
                    {result.after_duration_ms}
                    <span className="ml-0.5 text-xs font-semibold text-white/70">
                      ms
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px]">
                    <span className="text-white/55 line-through">
                      {result.before_duration_ms}ms
                    </span>
                    <span className="inline-flex items-center rounded bg-[#F39221] px-1.5 py-0.5 font-bold text-white">
                      <ArrowDownRight className="h-3 w-3" />-{result.latency_saved_pct}%
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-[#DDE3EA] bg-[#F8FAFC] p-4">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#7B8A99]">
                    Token Cost Delta
                  </div>
                  <div className="font-display tabular-nums mt-1.5 text-3xl font-bold text-[#3B4856]">
                    ${result.after_cost_usd.toFixed(4)}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px]">
                    <span className="text-[#8A97A4] line-through">
                      ${result.before_cost_usd.toFixed(4)}
                    </span>
                    <span className="font-extrabold text-[#F39221]">
                      -{result.cost_saved_pct}%
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-[#DDE3EA] bg-[#F8FAFC] p-4">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#7B8A99]">
                    Spans Optimized
                  </div>
                  <div className="font-display tabular-nums mt-1.5 text-3xl font-bold text-[#3B4856]">
                    {result.diffs.length}
                    <span className="ml-1 text-xs font-semibold text-[#8A97A4]">
                      / {trace.span_count}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#6B7A89]">
                    {result.latency_saved_ms}ms saved
                  </div>
                </div>
              </div>

              {/* Per-Span Comparison Wireframe Cards */}
              <div className="space-y-2.5">
                {result.diffs.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#CBD2D9] bg-[#F8FAFC] p-6 text-center font-mono text-xs text-[#7B8A99]">
                    Toggle optimization levers on the left to simulate latency &amp; cost savings.
                  </div>
                ) : (
                  result.diffs.map((d) => {
                    const maxMs = Math.max(1, d.before_ms, d.after_ms)
                    return (
                      <div
                        key={d.span_id}
                        className="rounded-md border border-[#DDE3EA] bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#3B4856]">
                            {d.operation}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                              d.delta_ms <= 0
                                ? 'bg-[#FFF4E5] text-[#D97706]'
                                : 'bg-[#F1F5F9] text-[#475569]'
                            }`}
                          >
                            {d.delta_ms > 0 ? `+${d.delta_ms}` : d.delta_ms}ms
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1.5 font-mono text-[10px]">
                          <div className="flex items-center gap-3">
                            <span className="w-12 font-semibold text-[#7B8A99]">
                              Before
                            </span>
                            <div className="h-2.5 flex-1 overflow-hidden rounded-sm bg-[#EDF2F7]">
                              <div
                                className="h-full bg-[#9AA5B1]"
                                style={{ width: `${(d.before_ms / maxMs) * 100}%` }}
                              />
                            </div>
                            <span className="tabular-nums w-14 text-right text-[#6B7A89]">
                              {d.before_ms}ms
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="w-12 font-bold text-[#F39221]">After</span>
                            <div className="h-2.5 flex-1 overflow-hidden rounded-sm bg-[#EDF2F7]">
                              <div
                                className="h-full bg-[#F39221]"
                                style={{
                                  width: `${Math.max(2, (d.after_ms / maxMs) * 100)}%`,
                                }}
                              />
                            </div>
                            <span className="tabular-nums w-14 text-right font-extrabold text-[#3B4856]">
                              {d.after_ms}ms
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 font-mono text-[10px] font-semibold text-[#4B5966]">
                          ↳ {d.note}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
