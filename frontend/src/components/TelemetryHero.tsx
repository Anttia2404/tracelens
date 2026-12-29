import { AlertTriangle, ArrowDown, Coins, Gauge, ShieldCheck } from 'lucide-react'
import type { AnalyzedTrace, MetricsSummary } from '../types/trace'

interface TelemetryHeroProps {
  metrics: MetricsSummary
  traces: AnalyzedTrace[]
  onFilterAnomalies: () => void
}

function BlueprintCap({ title }: { title: string }) {
  return (
    <div className="overflow-hidden rounded-t-lg">
      <div className="font-display bg-[#4B5966] px-4 py-2.5 text-center text-[12px] font-bold uppercase tracking-[0.12em] text-white">
        {title}
      </div>
      <div className="flex items-center justify-center bg-[#F39221] py-1 text-white">
        <ArrowDown className="h-3 w-3 stroke-[3]" />
      </div>
    </div>
  )
}

export function TelemetryHero({
  metrics,
  traces,
  onFilterAnomalies,
}: TelemetryHeroProps) {
  const series = [...traces].reverse().map((t) => t.total_duration_ms)
  const points = series.length >= 2 ? series : [120, 940, 2340, 470, 3180]
  const maxVal = Math.max(...points, 100)
  const width = 160
  const height = 42

  const coords = points.map((val, i) => {
    const x = (i / Math.max(1, points.length - 1)) * width
    const y = height - 6 - (val / maxVal) * (height - 12)
    return { x, y }
  })

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ')
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`

  const healthyPct = Math.max(0, Math.min(100, Math.round(100 - metrics.error_rate_pct)))
  const radius = 19
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (healthyPct / 100) * circumference

  const totalIn = traces.reduce(
    (sum, t) => sum + t.spans.reduce((s, sp) => s + sp.tokens_in, 0),
    0,
  )
  const totalOut = traces.reduce(
    (sum, t) => sum + t.spans.reduce((s, sp) => s + sp.tokens_out, 0),
    0,
  )
  const inPct =
    totalIn + totalOut > 0 ? Math.round((totalIn / (totalIn + totalOut)) * 100) : 80

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {/* COLUMN CARD 1: TAIL LATENCY */}
      <div className="ux-card overflow-hidden rounded-lg">
        <BlueprintCap title="Tail Latency (P95)" />
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7B8A99]">
                <Gauge className="h-3.5 w-3.5 text-[#F39221]" /> Percentile
              </div>
              <div className="font-display tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[#3B4856]">
                {metrics.p95_ms}
                <span className="ml-0.5 text-xs font-bold text-[#8A97A4]">ms</span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-11 w-24 shrink-0 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="uxSpark" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F39221" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#F39221" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#uxSpark)" />
              <path
                d={linePath}
                fill="none"
                stroke="#F39221"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {coords.length > 0 && (
                <circle
                  cx={coords[coords.length - 1].x}
                  cy={coords[coords.length - 1].y}
                  r="3.2"
                  fill="#4B5966"
                />
              )}
            </svg>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#E6EBF1] pt-2.5 text-[11px] font-medium text-[#7B8A99]">
            <span>P50: {metrics.p50_ms}ms</span>
            <span>P99: {metrics.p99_ms}ms</span>
          </div>
        </div>
      </div>

      {/* COLUMN CARD 2: LLM TOKEN SPEND */}
      <div className="ux-card overflow-hidden rounded-lg">
        <BlueprintCap title="LLM Token Spend" />
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7B8A99]">
              <Coins className="h-3.5 w-3.5 text-[#F39221]" /> Cost &amp; Volume
            </span>
            <span className="rounded bg-[#F1F4F8] px-2 py-0.5 text-[11px] font-semibold text-[#4B5966]">
              {metrics.total_tokens.toLocaleString()} tok
            </span>
          </div>
          <div className="font-display tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[#3B4856]">
            ${metrics.total_cost_usd.toFixed(4)}
          </div>
          <div className="mt-3.5">
            <div className="flex h-2.5 w-full overflow-hidden rounded bg-[#E9EEF3]">
              <div className="h-full bg-[#4B5966]" style={{ width: `${inPct}%` }} />
              <div
                className="h-full bg-[#F39221]"
                style={{ width: `${100 - inPct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-[#7B8A99]">
              <span>Input {inPct}%</span>
              <span className="text-[#D97706]">Output {100 - inPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* COLUMN CARD 3: HEALTH & SUCCESS */}
      <div className="ux-card overflow-hidden rounded-lg">
        <BlueprintCap title="Service Health" />
        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7B8A99]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4B5966]" /> Success Rate
            </span>
            <div className="font-display tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[#3B4856]">
              {healthyPct}%
            </div>
            <div className="mt-2 text-[11px] font-medium text-[#7B8A99]">
              {metrics.total_traces} traces · Err{' '}
              <span className={metrics.error_rate_pct > 0 ? 'text-[#D94848]' : ''}>
                {metrics.error_rate_pct}%
              </span>
            </div>
          </div>

          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 48 48" className="h-14 w-14 -rotate-90">
              <circle
                cx="24"
                cy="24"
                r={radius}
                fill="none"
                stroke="#E4E9EF"
                strokeWidth="5"
              />
              <circle
                cx="24"
                cy="24"
                r={radius}
                fill="none"
                stroke={healthyPct >= 85 ? '#4B5966' : '#F39221'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute font-mono text-[10px] font-extrabold text-[#4B5966]">
              OK
            </span>
          </div>
        </div>
      </div>

      {/* COLUMN CARD 4: DARK SLATE ANOMALY RADAR (matching UXFlowcharts dark blocks) */}
      <button
        type="button"
        onClick={onFilterAnomalies}
        className="ux-card-dark group flex cursor-pointer flex-col justify-between overflow-hidden rounded-lg text-left transition-transform hover:-translate-y-0.5"
      >
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="font-display flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-white/85">
              <AlertTriangle className="h-3.5 w-3.5 text-[#F39221]" /> Anomalies
            </span>
            <span className="rounded bg-white/12 px-2 py-0.5 text-[10px] font-semibold text-white">
              Filter
            </span>
          </div>
          <div className="tabular-nums mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-white">
              {metrics.anomaly_count}
            </span>
            <span className="text-xs text-white/75">
              auto-flagged issues
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px] font-medium">
            <span className="rounded bg-white/12 px-2 py-0.5 text-white/90">N+1 DB</span>
            <span className="rounded bg-white/12 px-2 py-0.5 text-white/90">
              Token Bloat
            </span>
            <span className="rounded bg-white/12 px-2 py-0.5 text-white/90">
              504 Timeout
            </span>
          </div>
        </div>
        <div className="font-display flex items-center justify-center gap-1.5 bg-[#F39221] py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white transition-colors group-hover:bg-[#e58515]">
          <span>Inspect Issues</span>
          <ArrowDown className="h-3 w-3 stroke-[3]" />
        </div>
      </button>
    </div>
  )
}
