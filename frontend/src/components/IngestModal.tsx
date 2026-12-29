import { Upload, X } from 'lucide-react'
import { useState } from 'react'
import type { TraceIngestPayload } from '../types/trace'

interface IngestModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (payload: TraceIngestPayload) => Promise<void>
}

const SAMPLE_OTLP_JSON = JSON.stringify(
  {
    trace_id: 'tr_custom_demo01',
    name: 'POST /api/v1/checkout (Custom OTLP Import)',
    root_service: 'checkout-api',
    environment: 'staging',
    timestamp: new Date().toISOString().slice(0, 19) + 'Z',
    spans: [
      {
        span_id: 'c_0',
        parent_span_id: null,
        trace_id: 'tr_custom_demo01',
        service: 'checkout-api',
        operation: 'POST /api/v1/checkout',
        kind: 'HTTP',
        start_ms: 0,
        duration_ms: 1260,
        status: 'OK',
        tokens_in: 0,
        tokens_out: 0,
        cost_usd: 0,
        attributes: { 'http.status_code': 200, currency: 'USD' },
        events: [],
      },
      {
        span_id: 'c_1',
        parent_span_id: 'c_0',
        trace_id: 'tr_custom_demo01',
        service: 'fraud-ml',
        operation: 'score_transaction_model',
        kind: 'LLM',
        start_ms: 25,
        duration_ms: 890,
        status: 'OK',
        tokens_in: 3650,
        tokens_out: 95,
        cost_usd: 0.0072,
        attributes: { model: 'risk-explain-v2', decision: 'ALLOW' },
        events: [],
      },
      {
        span_id: 'c_2',
        parent_span_id: 'c_0',
        trace_id: 'tr_custom_demo01',
        service: 'payments-db',
        operation: 'INSERT INTO ledger_entries',
        kind: 'DB',
        start_ms: 925,
        duration_ms: 310,
        status: 'OK',
        tokens_in: 0,
        tokens_out: 0,
        cost_usd: 0,
        attributes: { 'db.system': 'postgresql', isolation: 'SERIALIZABLE' },
        events: [],
      },
    ],
  },
  null,
  2,
)

export function IngestModal({ open, onClose, onSubmit }: IngestModalProps) {
  const [rawJson, setRawJson] = useState(SAMPLE_OTLP_JSON)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const parsed = JSON.parse(rawJson) as TraceIngestPayload
      if (!parsed.trace_id || !Array.isArray(parsed.spans) || parsed.spans.length === 0) {
        setError('JSON must contain a valid trace_id and non-empty spans array.')
        return
      }
      await onSubmit(parsed)
      onClose()
    } catch (err) {
      setError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B4856]/45 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={handleIngest}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-[#CBD2D9] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between bg-[#4B5966] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
            <Upload className="h-4 w-4 text-[#F39221]" /> Import OTLP Trace JSON
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded p-1 text-white/75 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="h-1.5 bg-[#F39221]" />

        <div className="p-5">
          <textarea
            rows={14}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            className="w-full rounded-md border border-[#CBD2D9] bg-[#F8FAFC] p-3.5 font-mono text-xs text-[#3B4856] focus:border-[#F39221] focus:outline-none"
          />
          {error && (
            <p className="mt-2 font-mono text-xs font-semibold text-[#D94848]">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded border border-[#CBD2D9] px-4 py-2 font-mono text-xs font-bold text-[#4B5966] hover:bg-[#F4F6F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded bg-[#F39221] px-4 py-2 font-mono text-xs font-extrabold uppercase text-white hover:bg-[#e18215]"
            >
              Analyze &amp; Ingest
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
