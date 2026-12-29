from pathlib import Path
from fastapi.testclient import TestClient

from app.analyzer import analyze_trace, compute_critical_path, compute_percentile, detect_anomalies
from app.main import app, storage
from app.models import ReplayConfig
from app.replay import simulate_replay
from app.seed import build_seed_traces


def test_linear_percentile_calculation():
    data = [100.0, 200.0, 300.0, 400.0, 500.0]
    assert compute_percentile(data, 50) == 300.0
    assert compute_percentile(data, 95) == 480.0
    assert compute_percentile([], 99) == 0.0


def test_critical_path_and_token_bloat_detection():
    rag_trace = analyze_trace(build_seed_traces()[0])
    assert "sp_100" in rag_trace.critical_path_span_ids
    assert "sp_105" in rag_trace.critical_path_span_ids
    codes = {a.code for a in rag_trace.anomalies}
    assert "LLM_TOKEN_BLOAT" in codes


def test_n_plus_one_db_detection_and_batch_replay():
    risk_trace = analyze_trace(build_seed_traces()[1])
    codes = {a.code for a in risk_trace.anomalies}
    assert "N_PLUS_ONE_DB" in codes

    replayed = simulate_replay(risk_trace, ReplayConfig(batch_db_queries=True))
    assert replayed.after_duration_ms < replayed.before_duration_ms
    assert replayed.latency_saved_pct > 40.0


def test_semantic_cache_replay_zeroes_llm_cost():
    rag_trace = analyze_trace(build_seed_traces()[0])
    replayed = simulate_replay(rag_trace, ReplayConfig(enable_semantic_cache=True))
    assert replayed.after_cost_usd == 0.0
    assert replayed.cost_saved_pct == 100.0
    assert replayed.latency_saved_pct > 50.0


def test_fastapi_endpoints_end_to_end(tmp_path: Path):
    storage.db_path = tmp_path / "test_tracelens.db"
    storage._init_db()
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["stored_traces"] >= 4

        traces = client.get("/api/traces")
        assert traces.status_code == 200
        first_id = traces.json()[0]["trace_id"]

        replay = client.post(
            f"/api/traces/{first_id}/replay",
            json={"enable_semantic_cache": False, "llm_model_tier": "flash", "rag_top_k": 4},
        )
        assert replay.status_code == 200
        assert replay.json()["trace_id"] == first_id

        metrics = client.get("/api/metrics")
        assert metrics.status_code == 200
        assert metrics.json()["total_traces"] >= 4
