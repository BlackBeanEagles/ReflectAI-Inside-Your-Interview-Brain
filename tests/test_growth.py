"""Growth observations, existing account boundaries and guest fallback."""
from fastapi.testclient import TestClient
import pytest

from app.main import app
from api.routes.auth import get_optional_user
from services import evaluator, session_manager
from services.history_analytics import compare_to_past_reports

ANSWER = "I cached the product list for a minute to avoid making repeated database requests."


@pytest.fixture(autouse=True)
def isolated_request_buckets(monkeypatch):
    # TestClient shares one loopback address. Keep the real per-client limiter
    # active without consuming unrelated tests' request budgets.
    from collections import defaultdict, deque
    import app.main as main
    monkeypatch.setattr(main, "_request_log", defaultdict(deque))


def interaction(sid):
    return dict(session_id=sid, question="Why cache?", answer=ANSWER, round_type="technical",
                final_score=5, scores={"depth": 5},
                feedback={"strength":"Specific", "weakness":"No alternative", "improvement":"Explain the cost"},
                practice_signal={"kind":"tradeoff", "skill":"depth"},
                evidence={"depth":{"quote":"I cached the product list", "reason":"No alternative given"}})


@pytest.mark.parametrize("code,quote,accepted", [
    ("tradeoff | depth", "I cached the product list", True),
    ("tradeoff | depth", "fabricated quote", False),
    ("unknown | depth", "I cached the product list", False),
    ("tradeoff | clarity", "I cached the product list", False),
    ("NONE", "I cached the product list", False),
])
def test_coaching_signal_requires_matching_evidence(monkeypatch, code, quote, accepted):
    raw = ("Depth: 5\nCorrectness: 6\nClarity: 6\nCompleteness: 7\nFinal Score: 6\n"
           f"Evidence Depth: {quote} | No alternative given\nPractice signal: {code}")
    monkeypatch.setattr(evaluator, "call_llm", lambda *a, **kw: raw)
    response = TestClient(app).post("/evaluate-answer", json={
        "question":"Why cache?", "answer":ANSWER, "answer_type":"technical"})
    assert response.status_code == 200
    assert response.json()["final_score"] == 6
    assert bool(response.json()["practice_signal"]) == accepted


def test_guest_signal_round_trip_and_invalid_evidence():
    c = TestClient(app)
    sid = c.post("/session/start").json()["session_id"]
    row = interaction(sid)
    c.post("/session/add-interaction", json=row).raise_for_status()
    row["evidence"]["depth"]["quote"] = "invented"
    c.post("/session/add-interaction", json=row).raise_for_status()
    transcript = c.post(f"/session/{sid}/report").json()["transcript"]
    assert transcript[0]["practice_signal"] == row["practice_signal"]
    assert transcript[1]["practice_signal"] is None


def test_owner_guards_and_no_guest_write():
    c = TestClient(app)
    sid = session_manager.create_session(user_id=23)
    try:
        for user in (None, {"user_id": 24}):
            app.dependency_overrides[get_optional_user] = lambda: user
            assert c.post("/session/add-interaction",json=interaction(sid)).status_code == 403
            assert c.post("/parse-resume",data={"session_id":sid,"text":"Skills: Python"}).status_code == 403
            assert c.post("/next-question",json={"session_id":sid,"skills":["Python"]}).status_code == 403
        assert session_manager.get_session_count(sid) == 0
        app.dependency_overrides[get_optional_user] = lambda: {"user_id":23}
        c.post("/session/add-interaction",json=interaction(sid)).raise_for_status()
        assert session_manager.get_session_count(sid) == 1
    finally:
        app.dependency_overrides.pop(get_optional_user, None)


def test_empty_interviews_do_not_change_benchmark():
    empty = {"overall_score":0, "total_questions":0}
    actual = {"overall_score":0, "total_questions":1}
    assert compare_to_past_reports(empty,[{"report":actual}]) is None
    result=compare_to_past_reports(actual,[{"report":empty},{"report":actual}])
    assert result["overall_score"]["session_count"] == 1


def test_observations_need_two_answers():
    from services.report_generator import _detect_patterns, _round_pattern_lists
    row = interaction("one")
    row["scores"] = {"depth": 3, "clarity": 8}
    assert _round_pattern_lists([row], 1) == ([], [])
    assert not any("Consistently" in note for note in _detect_patterns([row])["patterns"])
    assert all(_round_pattern_lists([row, row], 2))


def test_coach_fallback_is_an_exercise(monkeypatch):
    from services import cognitive_pipeline
    monkeypatch.setattr(cognitive_pipeline, "call_llm", lambda *a, **kw: "LLM error")
    note = cognitive_pipeline._cognitive_coach_llm({"clarity": "medium"}, "mixed", .6, [], "")
    assert "decision" in note and "impulsivity" not in note
