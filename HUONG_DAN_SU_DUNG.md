# Hướng dẫn sử dụng TraceLens

**TraceLens** là công cụ **Distributed Tracing & AI/RAG Replay Debugger** giúp theo dõi thời gian thực thi từng bước (span) trong một request, tự động phát hiện lỗi hiệu năng (**N+1 DB**, **LLM Token Bloat**, **Single Bottleneck**, **504 Timeout**) và mô phỏng tối ưu độ trễ/chi phí trước khi sửa code thật.

---

## 1. Khởi chạy hệ thống trên máy (Windows PowerShell)

### Bước 1: Chạy Backend Collector (FastAPI + SQLite WAL)
```powershell
cd C:\Users\Hi\.gemini\antigravity\scratch\tracelens\backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8790
```
Kiểm tra nhanh tại: `http://127.0.0.1:8790/api/health` hoặc tài liệu Swagger API tại `http://127.0.0.1:8790/docs`.

### Bước 2: Chạy giao diện Frontend Workbench
Mở terminal thứ 2:
```powershell
cd C:\Users\Hi\.gemini\antigravity\scratch\tracelens\frontend
npm run dev -- --port 5174
```
Truy cập trình duyệt tại **`http://localhost:5174`**. Ở góc trên phải sẽ hiển thị **`FASTAPI COLLECTOR :8790 LIVE`**.

### Bước 3: Chạy bộ kiểm thử tự động (Unit & Integration Tests)
```powershell
cd C:\Users\Hi\.gemini\antigravity\scratch\tracelens\backend
.\.venv\Scripts\pytest.exe -v
```

---

## 2. Cách sử dụng 4 tính năng chính trên giao diện

1. **Chọn hoặc tạo Trace mới**:
   - Cột **Recent Traces** bên trái liệt kê các request mẫu thực tế (*Tuition Cited Q&A*, *N+1 DB Anomaly*, *504 Timeout*, *Semantic Cache HIT*).
   - Bấm **`+ Emit Live Trace`** để bắn 1 request mô phỏng mới vào Collector.
   - Bấm **`Import OTLP`** để dán trực tiếp JSON trace của bạn và phân tích ngay.
2. **Đọc biểu đồ `Execution Waterfall`**:
   - Mỗi dòng biểu diễn 1 bước con (span) theo trục mili-giây (`0ms → tổng thời gian`).
   - Bật/tắt **`Critical Path`** (viền cam) để nhìn rõ chuỗi bước nối tiếp quyết định tổng thời gian chờ của request.
3. **Soi chi tiết tại `Span Inspector`**:
   - Bấm vào bất kỳ thanh nào trên Waterfall để xem **Duration vs. Self-Time**, lượng **Token In/Out**, chi phí **USD**, các thuộc tính **Attributes** (SQL, model, `top_k`, lỗi pod) và **Events** (TTFT, guardrail pass).
4. **Thử nghiệm tối ưu với `What-If Replay`**:
   - Bấm tab **`What-If Replay`** ở góc trên phải vùng chi tiết trace.
   - Thử đổi **LLM Inference Tier** (`Pro → Flash / Mini`), kéo thanh **`RAG top_k`**, bật **`Enable Semantic Cache`**, **`Collapse N+1 DB Queries`** hoặc **`Parallel ES + Vector Retrieval`**.
   - Xem ngay kết quả so sánh **Before vs. After** (ms và % tiền tiết kiệm) cho từng span.

---

## 3. Tích hợp Python SDK vào dự án thật của bạn (VD: `UTE-RAG`, `IntelRadar`)

Sao chép file `sdk/tracelens_sdk.py` hoặc import trực tiếp:
```python
from sdk.tracelens_sdk import TraceSession, trace_span

@trace_span("es-retriever", "elasticsearch.hybrid_search", kind="RETRIEVAL")
def retrieve_docs(query: str):
    return ["doc_1", "doc_2"]

@trace_span("llm-engine", "gemini.generate", kind="LLM", tokens_in=3200, cost_usd=0.007)
def synthesize(chunks):
    return "Answered with citations"

with TraceSession("POST /api/rag/ask", root_service="rag-api"):
    docs = retrieve_docs("Hạn đóng học phí")
    synthesize(docs)
```
Chạy thử ngay bằng lệnh:
```powershell
cd C:\Users\Hi\.gemini\antigravity\scratch\tracelens
python sdk/tracelens_sdk.py
```
Trace mới sẽ lập tức xuất hiện ở đầu danh sách **Recent Traces** trên `http://localhost:5174`!
