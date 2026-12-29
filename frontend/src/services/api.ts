import { analyzeTrace } from '../engine/analyzer'
import { simulateReplayLocal } from '../engine/replayEngine'
import { generateLiveSimulatedTrace, SEED_TRACES } from '../engine/seedTraces'
import type {
  AnalyzedTrace,
  ReplayConfig,
  ReplayResult,
  TraceIngestPayload,
} from '../types/trace'

const COLLECTOR_URL =
  import.meta.env.VITE_TRACELENS_API_URL || 'http://127.0.0.1:8790'

export type CollectorMode = 'fastapi-live' | 'browser-engine'

export async function detectAndLoadTraces(): Promise<{
  mode: CollectorMode
  traces: AnalyzedTrace[]
}> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 900)
    const res = await fetch(`${COLLECTOR_URL}/api/traces`, {
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (res.ok) {
      const data = (await res.json()) as AnalyzedTrace[]
      return { mode: 'fastapi-live', traces: data }
    }
  } catch {
    // Graceful fallback to embedded TypeScript engine (for static Vercel demos)
  }
  return {
    mode: 'browser-engine',
    traces: SEED_TRACES.map(analyzeTrace),
  }
}

export async function runReplay(
  mode: CollectorMode,
  trace: AnalyzedTrace,
  config: ReplayConfig,
): Promise<ReplayResult> {
  if (mode === 'fastapi-live') {
    try {
      const res = await fetch(
        `${COLLECTOR_URL}/api/traces/${encodeURIComponent(trace.trace_id)}/replay`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        },
      )
      if (res.ok) {
        return (await res.json()) as ReplayResult
      }
    } catch {
      // Fall back to deterministic client engine
    }
  }
  return simulateReplayLocal(trace, config)
}

export async function ingestTrace(
  mode: CollectorMode,
  payload: TraceIngestPayload,
): Promise<AnalyzedTrace> {
  if (mode === 'fastapi-live') {
    try {
      const res = await fetch(`${COLLECTOR_URL}/api/traces/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        return (await res.json()) as AnalyzedTrace
      }
    } catch {
      // Fall back locally
    }
  }
  return analyzeTrace(payload)
}

export async function simulateTrace(
  mode: CollectorMode,
  seq: number,
): Promise<AnalyzedTrace> {
  if (mode === 'fastapi-live') {
    try {
      const res = await fetch(`${COLLECTOR_URL}/api/traces/simulate`, {
        method: 'POST',
      })
      if (res.ok) {
        return (await res.json()) as AnalyzedTrace
      }
    } catch {
      // Fall back locally
    }
  }
  return analyzeTrace(generateLiveSimulatedTrace(seq))
}
