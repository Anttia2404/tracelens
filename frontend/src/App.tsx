import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  FlaskConical,
  Layers,
  Plus,
  Radio,
  Search,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ArchitectureGuideModal } from './components/ArchitectureGuideModal'
import { IngestModal } from './components/IngestModal'
import { ReplayDiffPanel } from './components/ReplayDiffPanel'
import { SpanInspector } from './components/SpanInspector'
import { TelemetryHero } from './components/TelemetryHero'
import { TraceLensLogo } from './components/TraceLensLogo'
import { WaterfallView } from './components/WaterfallView'
import { summarizeMetrics } from './engine/analyzer'
import {
  detectAndLoadTraces,
  ingestTrace,
  simulateTrace,
  type CollectorMode,
} from './services/api'
import type { AnalyzedTrace, SpanModel, TraceIngestPayload } from './types/trace'

export function App() {
  const [mode, setMode] = useState<CollectorMode>('browser-engine')
  const [traces, setTraces] = useState<AnalyzedTrace[]>([])
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null)
  const [selectedSpan, setSelectedSpan] = useState<SpanModel | null>(null)
  const [activeView, setActiveView] = useState<'waterfall' | 'replay'>('waterfall')
  const [highlightCritical, setHighlightCritical] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OK' | 'ISSUE'>('ALL')
  const [ingestOpen, setIngestOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [simSeq, setSimSeq] = useState(101)

  useEffect(() => {
    detectAndLoadTraces().then(({ mode: detectedMode, traces: loaded }) => {
      setMode(detectedMode)
      setTraces(loaded)
      if (loaded.length > 0) {
        setSelectedTraceId(loaded[0].trace_id)
        setSelectedSpan(loaded[0].spans[0] ?? null)
      }
    })
  }, [])

  const filteredTraces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return traces.filter((t) => {
      const statusOk =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'OK'
            ? t.status === 'OK' && t.anomalies.length === 0
            : t.status !== 'OK' || t.anomalies.length > 0

      if (!statusOk) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.root_service.toLowerCase().includes(q) ||
        t.trace_id.toLowerCase().includes(q)
      )
    })
  }, [traces, searchQuery, statusFilter])

  const selectedTrace = useMemo(
    () =>
      traces.find((t) => t.trace_id === selectedTraceId) ??
      filteredTraces[0] ??
      null,
    [traces, filteredTraces, selectedTraceId],
  )

  const metrics = useMemo(() => summarizeMetrics(traces), [traces])

  const handleSelectTrace = (trace: AnalyzedTrace) => {
    setSelectedTraceId(trace.trace_id)
    setSelectedSpan(trace.spans[0] ?? null)
  }

  const handleSimulateLive = async () => {
    const created = await simulateTrace(mode, simSeq)
    setSimSeq((n) => n + 1)
    setTraces((prev) => [created, ...prev])
    setSelectedTraceId(created.trace_id)
    setSelectedSpan(created.spans[0] ?? null)
  }

  const handleIngestCustom = async (payload: TraceIngestPayload) => {
    const analyzed = await ingestTrace(mode, payload)
    setTraces((prev) => [
      analyzed,
      ...prev.filter((t) => t.trace_id !== analyzed.trace_id),
    ])
    setSelectedTraceId(analyzed.trace_id)
    setSelectedSpan(analyzed.spans[0] ?? null)
  }

  return (
    <div className="blueprint-paper min-h-screen text-[#3B4856]">
      <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-5 sm:px-8">
        {/* TOP BLUEPRINT META BAR (Echoing WWW.UXFLOWCHARTS.COM) */}
        <div className="font-display flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#8A97A4]">
          <span className="inline-flex items-center gap-2">
            <TraceLensLogo size="sm" />
            <span>ANTTIA2404 · OBSERVABILITY BLUEPRINT</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11.5px]">
            <Radio
              className={`h-3 w-3 ${
                mode === 'fastapi-live' ? 'animate-pulse text-[#F39221]' : 'text-[#4B5966]'
              }`}
            />
            {mode === 'fastapi-live'
              ? 'FASTAPI COLLECTOR :8790 LIVE'
              : 'EMBEDDED TS ENGINE'}
          </span>
        </div>

        {/* CENTERED UXFLOWCHARTS MASTHEAD WITH BRAND LOGO */}
        <header className="mt-4 flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-3.5">
            <TraceLensLogo size="lg" />
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-[0.06em] text-[#4B5966] sm:text-[3.25rem]">
              TRACELENS DEBUGGER
            </h1>
          </div>
          <p className="font-display mt-1.5 text-sm font-bold uppercase tracking-[0.16em] text-[#F39221] sm:text-base">
            FOR DISTRIBUTED TRACING &amp; AI/RAG PIPELINE ANALYSIS
          </p>
        </header>

        {/* SUB-HEADER INDEX LINE + ACTION BAR */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE3EA] pb-4">
          <div className="font-display text-xs font-bold uppercase tracking-[0.12em] text-[#7B8A99]">
            {metrics.total_traces} LIVE TRACE FLOWS | 01
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#CBD2D9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4B5966] transition-colors hover:border-[#4B5966]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import OTLP</span>
            </button>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#4B5966] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4B5966] transition-colors hover:bg-[#4B5966] hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Hướng dẫn sử dụng</span>
            </button>

            <button
              type="button"
              onClick={handleSimulateLive}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#F39221] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#e18215]"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.8]" />
              <span>Emit Live Trace</span>
            </button>
          </div>
        </div>

        {/* 4 BLUEPRINT TELEMETRY COLUMNS */}
        <div className="mt-6">
          <TelemetryHero
            metrics={metrics}
            traces={traces}
            onFilterAnomalies={() =>
              setStatusFilter((s) => (s === 'ISSUE' ? 'ALL' : 'ISSUE'))
            }
          />
        </div>

        {/* MAIN MODULAR WIREFRAME GRID */}
        <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* LEFT 3 COLS — TRACE BLUEPRINT CARDS COLUMN */}
          <aside className="ux-card flex flex-col overflow-hidden rounded-lg xl:col-span-3">
            <div className="font-display bg-[#4B5966] px-4 py-2.5 text-center text-[12px] font-bold uppercase tracking-[0.12em] text-white">
              Recent Traces ({filteredTraces.length})
            </div>
            <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
              <ArrowDown className="h-3 w-3 stroke-[3]" />
            </div>

            <div className="space-y-3 p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A97A4]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search service, route, id..."
                  className="w-full rounded border border-[#CBD2D9] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs text-[#3B4856] placeholder-[#9AA5B1] focus:border-[#F39221] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 rounded border border-[#DDE3EA] bg-[#F4F6F9] p-1">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'ISSUE', label: 'Issues' },
                    { id: 'OK', label: 'Healthy' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`cursor-pointer rounded py-1 text-[11px] font-semibold transition-colors ${
                      statusFilter === f.id
                        ? 'bg-[#4B5966] text-white'
                        : 'text-[#6B7A89] hover:text-[#3B4856]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 overflow-y-auto xl:max-h-[600px]">
                {filteredTraces.map((tr) => {
                  const active = selectedTrace?.trace_id === tr.trace_id
                  return (
                    <button
                      key={tr.trace_id}
                      type="button"
                      onClick={() => handleSelectTrace(tr)}
                      className={`w-full cursor-pointer rounded-md border p-3 text-left transition-all ${
                        active
                          ? 'border-[#3F4C58] bg-[#4B5966] text-white shadow-sm'
                          : 'border-[#DDE3EA] bg-white text-[#3B4856] hover:border-[#F39221]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate font-mono text-[10px] font-bold uppercase ${
                            active ? 'text-white/75' : 'text-[#7B8A99]'
                          }`}
                        >
                          {tr.root_service}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                            tr.status !== 'OK'
                              ? 'bg-[#D94848] text-white'
                              : tr.anomalies.length > 0
                                ? 'bg-[#F39221] text-white'
                                : active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-[#E9EEF3] text-[#4B5966]'
                          }`}
                        >
                          {tr.status !== 'OK'
                            ? tr.status
                            : tr.anomalies.length > 0
                              ? `${tr.anomalies.length} WARN`
                              : 'OK'}
                        </span>
                      </div>
                      <div
                        className={`mt-1.5 line-clamp-2 text-xs font-semibold leading-snug ${
                          active ? 'text-white' : 'text-[#3B4856]'
                        }`}
                      >
                        {tr.name}
                      </div>
                      <div
                        className={`tabular-nums mt-2 flex items-center justify-between font-mono text-[10px] ${
                          active ? 'text-white/80' : 'text-[#7B8A99]'
                        }`}
                      >
                        <span className="font-bold">{tr.total_duration_ms}ms</span>
                        <span>{tr.span_count} spans</span>
                        {tr.total_cost_usd > 0 && (
                          <span
                            className={
                              active
                                ? 'font-bold text-[#F39221]'
                                : 'font-bold text-[#D97706]'
                            }
                          >
                            ${tr.total_cost_usd.toFixed(4)}
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </aside>

          {/* RIGHT 9 COLS — SELECTED TRACE WORKBENCH */}
          <section className="space-y-4 xl:col-span-9">
            {selectedTrace ? (
              <>
                {/* Active Trace Header + Mode Switcher */}
                <div className="ux-card flex flex-wrap items-center justify-between gap-4 rounded-lg px-5 py-3.5">
                  <div>
                    <h2 className="font-display text-lg font-bold tracking-tight text-[#3B4856]">
                      {selectedTrace.name}
                    </h2>
                    <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[#7B8A99]">
                      <span>
                        Total:{' '}
                        <strong className="font-mono text-[#3B4856]">
                          {selectedTrace.total_duration_ms}ms
                        </strong>
                      </span>
                      <span>•</span>
                      <span>
                        Tokens:{' '}
                        <strong className="font-mono text-[#3B4856]">
                          {selectedTrace.total_tokens.toLocaleString()}
                        </strong>
                      </span>
                      <span>•</span>
                      <span>
                        Cost:{' '}
                        <strong className="font-mono text-[#D97706]">
                          ${selectedTrace.total_cost_usd.toFixed(4)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex rounded border border-[#CBD2D9] bg-[#F4F6F9] p-1">
                    <button
                      type="button"
                      onClick={() => setActiveView('waterfall')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        activeView === 'waterfall'
                          ? 'bg-[#4B5966] text-white'
                          : 'text-[#6B7A89] hover:text-[#3B4856]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Waterfall</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('replay')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        activeView === 'replay'
                          ? 'bg-[#F39221] text-white'
                          : 'text-[#6B7A89] hover:text-[#3B4856]'
                      }`}
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      <span>What-If Replay</span>
                    </button>
                  </div>
                </div>

                {/* Anomaly Findings */}
                {selectedTrace.anomalies.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {selectedTrace.anomalies.map((an, i) => (
                      <div
                        key={i}
                        className={`ux-card flex items-start gap-3 rounded-lg border-l-4 px-4 py-3 ${
                          an.severity === 'high'
                            ? 'border-l-[#D94848]'
                            : 'border-l-[#F39221]'
                        }`}
                      >
                        <AlertTriangle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            an.severity === 'high'
                              ? 'text-[#D94848]'
                              : 'text-[#F39221]'
                          }`}
                        />
                        <div>
                          <div className="text-xs font-bold text-[#3B4856]">
                            {an.title}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B7A89]">
                            {an.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Waterfall + Inspector OR Replay Diff */}
                {activeView === 'waterfall' ? (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="lg:col-span-8">
                      <WaterfallView
                        trace={selectedTrace}
                        selectedSpanId={selectedSpan?.span_id ?? null}
                        onSelectSpan={setSelectedSpan}
                        highlightCriticalPath={highlightCritical}
                        onToggleCriticalPath={() => setHighlightCritical((v) => !v)}
                      />
                    </div>
                    <div className="lg:col-span-4">
                      <SpanInspector trace={selectedTrace} span={selectedSpan} />
                    </div>
                  </div>
                ) : (
                  <ReplayDiffPanel mode={mode} trace={selectedTrace} />
                )}
              </>
            ) : (
              <div className="ux-card rounded-lg p-12 text-center font-mono text-xs text-[#7B8A99]">
                No traces match the current filter.
              </div>
            )}
          </section>
        </div>

        {/* BLUEPRINT FOOTER (Echoing reference bottom bar) */}
        <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-[#DDE3EA] pt-5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8A97A4] sm:flex-row">
          <span className="inline-flex items-center gap-2">
            <TraceLensLogo size="sm" />
            <span>
              TRACELENS WORKBENCH · DISTRIBUTED TRACING &amp; AI/RAG REPLAY DEBUGGER
            </span>
          </span>
          <span>© 2026 ANTTIA2404 · ALL RIGHTS RESERVED</span>
        </footer>
      </div>

      <IngestModal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        onSubmit={handleIngestCustom}
      />

      <ArchitectureGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  )
}

export default App
