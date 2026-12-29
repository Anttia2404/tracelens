import { BookOpen, Check, Code2, Compass, Copy, Cpu, X } from 'lucide-react'
import { useState } from 'react'
import { TraceLensLogo } from './TraceLensLogo'

interface ArchitectureGuideModalProps {
  open: boolean
  onClose: () => void
}

type GuideTab = 'usage' | 'algorithms' | 'sdk'

const SDK_SNIPPET = `from sdk.tracelens_sdk import TraceSession, trace_span

@trace_span("es-retriever", "elasticsearch.hybrid_search", kind="RETRIEVAL")
def retrieve_docs(query: str):
    return ["chunk_1", "chunk_2", "chunk_3"]

@trace_span("llm-engine", "gemini.generate", kind="LLM", tokens_in=3200, cost_usd=0.007)
def synthesize(chunks):
    return f"Grounded answer from {len(chunks)} chunks"

with TraceSession("POST /api/rag/ask", root_service="rag-api"):
    chunks = retrieve_docs("Hạn đóng học phí HK2")
    synthesize(chunks)  # Tự động gửi nested spans về http://127.0.0.1:8790`

const CLI_SNIPPET = `# 1. Khởi động Backend Collector (FastAPI + SQLite WAL)
cd backend
.\\.venv\\Scripts\\uvicorn.exe app.main:app --reload --port 8790

# 2. Chạy Frontend Workbench (terminal thứ 2)
cd frontend
npm run dev -- --port 5174

# 3. Bắn thử 1 trace live từ Python SDK (terminal thứ 3)
python sdk/tracelens_sdk.py`

export function ArchitectureGuideModal({
  open,
  onClose,
}: ArchitectureGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('usage')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  if (!open) return null

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      setCopiedId(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B4856]/45 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#CBD2D9] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between bg-[#4B5966] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <TraceLensLogo size="sm" />
            <div>
              <div className="font-display text-sm font-bold uppercase tracking-[0.1em]">
                TraceLens — Hướng dẫn sử dụng &amp; Kiến trúc
              </div>
              <div className="text-[11px] text-white/75">
                Tài liệu thực hành nhanh cho người dùng &amp; chuẩn bị phỏng vấn
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="cursor-pointer rounded p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="h-1.5 bg-[#F39221]" />

        {/* 3 Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#DDE3EA] bg-[#F4F6F9] px-5 py-2.5">
          {(
            [
              { id: 'usage', icon: Compass, label: '1. Hướng dẫn 4 bước' },
              { id: 'algorithms', icon: Cpu, label: '2. Thuật toán & Phỏng vấn' },
              { id: 'sdk', icon: Code2, label: '3. Gắn Python SDK' },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#4B5966] text-white'
                    : 'bg-white text-[#4B5966] hover:bg-[#E9EEF3]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6 text-sm leading-relaxed text-[#4B5966]">
          {/* TAB 1: STEP-BY-STEP USER GUIDE */}
          {tab === 'usage' && (
            <div className="space-y-4">
              <div className="rounded-md border border-[#F39221]/40 bg-[#FFF8F0] px-4 py-3 text-xs text-[#3B4856]">
                <strong className="text-[#D97706]">TraceLens dùng để làm gì?</strong>{' '}
                Giúp bạn “chụp X-quang” từng request trong hệ thống Backend / AI RAG: biết chính xác
                bước nào gây chậm, tự bắt lỗi <strong>N+1 DB / Token Bloat / 504 Timeout</strong>,
                và mô phỏng thử các phương án tối ưu trước khi sửa code thật.
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {[
                  {
                    step: 'BƯỚC 01',
                    title: 'Chọn hoặc bắn Trace vào hệ thống',
                    desc: 'Chọn 1 trace ở cột Recent Traces bên trái (VD: Tuition Cited Q&A hoặc N+1 DB Anomaly). Bạn cũng có thể bấm nút cam "+ Emit Live Trace" để tạo request mới, hoặc "Import OTLP" để dán JSON trace của riêng mình.',
                  },
                  {
                    step: 'BƯỚC 02',
                    title: 'Đọc biểu đồ Execution Waterfall',
                    desc: 'Mỗi hàng là 1 bước thực thi (HTTP, RETRIEVAL, LLM, DB, CACHE). Bật nút "Critical Path" (viền cam) để nhìn ngay chuỗi bước nối tiếp đang quyết định tổng thời gian chờ.',
                  },
                  {
                    step: 'BƯỚC 03',
                    title: 'Soi chi tiết ở Span Inspector',
                    desc: 'Bấm vào bất kỳ thanh nào (VD: gemini-2.5-pro.generate_cited) để xem Duration vs Self-Time, số token In/Out, chi phí USD, câu SQL / attributes và mốc sự kiện (TTFT, Pod Eviction).',
                  },
                  {
                    step: 'BƯỚC 04',
                    title: 'Mô phỏng tối ưu tại What-If Replay',
                    desc: 'Chuyển sang tab "What-If Replay": thử bật Semantic Cache, gộp N+1 DB Queries, đổi LLM Tier (Pro → Flash/Mini) hoặc giảm RAG top_k để thấy ngay % độ trễ & tiền API tiết kiệm được.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-md border border-[#DDE3EA] border-t-3 border-t-[#F39221] bg-[#FAFBFC] p-4"
                  >
                    <div className="font-mono text-[10px] font-bold text-[#F39221]">
                      {item.step}
                    </div>
                    <h4 className="font-display mt-1 text-sm font-bold text-[#3B4856]">
                      {item.title}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5C6B7A]">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              {/* Color Legend */}
              <div className="rounded-md border border-[#DDE3EA] bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#3B4856]">
                  <BookOpen className="h-3.5 w-3.5 text-[#F39221]" /> Chú thích màu sắc Span trên Waterfall
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#4B5966] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    HTTP · Gateway
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#F39221] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    LLM · Model Inference
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#3C7A89] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    DB · PostgreSQL
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#6E7F91] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    RETRIEVAL · ES/Vector
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#D94848] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    ERROR / 504 TIMEOUT
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ALGORITHMS & INTERVIEW TALKING POINTS */}
          {tab === 'algorithms' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {[
                {
                  title: '1. Critical Path DAG Algorithm',
                  body: 'Từ root span, duyệt đệ quy xuống nhánh con kết thúc muộn nhất và gom các anh em chạy tuần tự chặn trước nó — giúp nhận diện đúng bước tối ưu được tổng độ trễ (tối ưu nhánh song song không giảm latency).',
                },
                {
                  title: '2. Interval-Merged Self-Time O(k log k)',
                  body: 'Nếu lấy tổng thời gian cha trừ thẳng tổng các con sẽ bị sai khi nhiều con chạy song song. TraceLens sắp xếp và gộp các khoảng [start, end] chồng lấn của span con trước khi trừ để tính Self-Time chuẩn xác.',
                },
                {
                  title: '3. Auto Anti-Pattern Detector',
                  body: 'Tự bắt 4 lỗi phổ biến ngoài production: N+1 DB (≥4 query cùng cha), LLM Context Bloat (≥3,500 token input), Single Bottleneck (>55% self-time) và Error Cascade (truy ngược span gốc gây lỗi 504).',
                },
                {
                  title: '4. P50 / P95 / P99 Linear Interpolation',
                  body: 'Đo độ trễ đuôi (tail latency) bằng nội suy tuyến tính giống chuẩn OpenTelemetry/NumPy vì giá trị trung bình (average) thường che giấu các request bị treo 3–5 giây.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-md border border-[#DDE3EA] border-t-3 border-t-[#4B5966] bg-[#FAFBFC] p-4"
                >
                  <h4 className="font-display text-sm font-bold text-[#3B4856]">
                    {card.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C6B7A]">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: PYTHON SDK & LOCAL SETUP */}
          {tab === 'sdk' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#3B4856]">
                    Gắn decorator @trace_span vào dự án Python / RAG của bạn
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('sdk', SDK_SNIPPET)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#CBD2D9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5966] hover:border-[#4B5966]"
                  >
                    {copiedId === 'sdk' ? (
                      <>
                        <Check className="h-3 w-3 text-[#F39221]" /> Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy SDK
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-[#3F4C58] bg-[#4B5966] p-4 font-mono text-[11px] leading-relaxed text-white">
                  {SDK_SNIPPET}
                </pre>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#3B4856]">
                    Chạy full-stack trên máy (PowerShell)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('cli', CLI_SNIPPET)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#CBD2D9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5966] hover:border-[#4B5966]"
                  >
                    {copiedId === 'cli' ? (
                      <>
                        <Check className="h-3 w-3 text-[#F39221]" /> Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy lệnh
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-[#DDE3EA] bg-[#F4F6F9] p-4 font-mono text-[11px] leading-relaxed text-[#3B4856]">
                  {CLI_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
