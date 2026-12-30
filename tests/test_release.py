"""Regression tests for interrupted requests, private data and service limits."""
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
import pytest

from app.main import app
from services import db, session_manager as sessions
from services.report_generator import _consistency_text


@pytest.fixture
def client(monkeypatch):
    from collections import defaultdict, deque
    import app.main as main
    monkeypatch.setattr(main, "_request_log", defaultdict(deque))
    return TestClient(app)


def payload(sid):
    return dict(session_id=sid, expected_count=0, question="Why cache?", answer="To avoid repeated work.",
                round_type="technical", scores={"depth": 5}, final_score=5,
                feedback=dict(strength="Clear", weakness="No examples", improvement="Add one."))


def test_save_retry_after_lost_response(client, monkeypatch):
    saved = []
    monkeypatch.setattr(db, "save_interaction", lambda *a, **kw: saved.append(a))
    sid = sessions.create_session(store_consent=True)
    data = payload(sid)
    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(lambda _: client.post("/session/add-interaction", json=data), range(2)))
    assert all(r.status_code == 200 for r in replies)
    assert replies[0].json() == replies[1].json()
    assert len(saved) == sessions.get_session_count(sid) == 1
    assert client.post("/session/add-interaction", json={**data, "answer":"Different"}).status_code == 409
    assert client.post("/session/add-interaction", json={**data, "expected_count":1}).json()["count"] == 2


def test_resume_preserves_only_supported_evidence(client):
    sid = sessions.create_session()
    data = payload(sid)
    data["evidence"] = {
        "depth": {"quote": "repeated work", "reason": "Names the cost."},
        "missing": {"quote": "made up", "reason": "Unsupported."},
    }
    data["practice_signal"] = {"kind": "reasoning", "skill": "depth"}
    assert client.post("/session/add-interaction", json=data).status_code == 200
    history = client.get(f"/session/{sid}").json()
    assert history["count"] == 1
    item = history["interactions"][0]
    assert item["evidence"] == {"depth": data["evidence"]["depth"]}
    assert item["practice_signal"] == data["practice_signal"]


def test_count_guard_precedes_report_generation(client, monkeypatch):
    import api.routes.session as routes
    monkeypatch.setattr(routes, "generate_report", lambda *a, **kw: pytest.fail("stale report"))
    sid = sessions.create_session()
    assert client.post("/session/add-interaction", json=payload(sid)).status_code == 200
    for count in (0, 2):
        assert client.post(f"/session/{sid}/report?expected_count={count}").status_code == 409
    assert client.post(f"/session/{sid}/report?expected_count=-1").status_code == 422


def test_expiry_cannot_recreate_an_anonymous_session(client, monkeypatch):
    sid = sessions.create_session(user_id=44)
    monkeypatch.setitem(sessions._last_touched, sid, 0)
    assert client.get(f"/session/{sid}").status_code == 404
    assert client.post("/session/add-interaction", json=payload(sid)).status_code == 404
    assert client.delete(f"/session/{sid}/reset").status_code == 404
    assert client.post("/next-question", json={"session_id":sid, "skills":["Python"]}).status_code == 404
    assert client.post("/parse-resume", data={"session_id":sid, "text":"Skills: Python"}).status_code == 404
    assert not sessions.session_exists(sid)


def test_memory_purge_is_owner_scoped():
    mine = sessions.create_session(user_id=11111, store_consent=True)
    other = sessions.create_session(user_id=22222)
    guest = sessions.create_session()
    sessions.purge_user_sessions(11111)
    assert not sessions.session_exists(mine) and not sessions.has_store_consent(mine)
    assert sessions.session_exists(other) and sessions.session_exists(guest)


@pytest.mark.parametrize("path", ["/parse-resume", "/predict-questions", "/ats-score"])
def test_reject_disguised_document(client, path):
    result = client.post(path, files={"file": ("resume.pdf", b"plain text", "application/pdf")})
    assert result.status_code == 422 and "PDF" in result.json()["detail"]


@pytest.mark.parametrize("patch", [{"scores":{"depth":-1}}, {"final_score":11}, {"answer":"  "}])
def test_reject_unusable_history(client, patch):
    sid = sessions.create_session()
    assert client.post("/session/add-interaction", json={**payload(sid), **patch}).status_code == 422
    assert not sessions.get_session_count(sid)


def test_variance_describes_the_scores_only():
    note = _consistency_text([{"final_score": 2}, {"final_score": 9}])
    assert "vary" in note and "nerves" not in note
