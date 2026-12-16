"""Contract tests for evidence, revised rubrics and next-session targeting."""
from fastapi.testclient import TestClient
from app.main import app
from agents import hr_agent
from services import evaluator
from services.decision_engine import decide_next_step


def test_missing_dimension_is_retryable():
    result = evaluator._parse_llm_response("Depth: 4\nFinal Score: 9", "technical")
    assert result["error"]


def test_zero_is_real_and_arithmetic_is_consistent():
    raw = "Correctness: 0\nClarity: 8\nDepth: 7\nCompleteness: 5\nFinal Score: 9"
    result = evaluator._parse_llm_response(raw, "technical")
    assert result["final_score"] == 5
    assert result["scores"]["correctness"] == 0


def test_skipped_warmups_preserve_first_technical_result():
    result = decide_next_step(question_count=3, current_round="technical",
                              score_history=[3], hr_scores_count=0)
    assert result["round"] == "stress"


def test_focus_reaches_prompt(monkeypatch):
    captured = []
    def question(prompt, **kwargs):
        captured.append(prompt)
        return "Can you explain a decision you made?"
    monkeypatch.setattr(hr_agent, "call_llm", question)
    response = TestClient(app).post("/next-question", json={
        "skills": ["Python"], "job_description": "Improve observability",
        "practice_focus": "structure", "experience_level": "Student"
    })
    assert response.status_code == 200
    assert all(term in captured[0] for term in ["observability", "structure", "Student"])


def test_replay_keeps_verified_evidence_without_mutating_interview(monkeypatch):
    client = TestClient(app)
    sid = client.post("/session/start", json={}).json()["session_id"]
    original = dict(question="Why a cache?", answer="It is faster.", round_type="technical",
                    scores={"depth": 3}, final_score=3,
                    feedback={"strength": "Direct", "weakness": "Thin", "improvement": "Explain cost"})
    client.post("/session/add-interaction", json={**original, "session_id": sid}).raise_for_status()
    def evaluate(prompt, **kwargs):
        return ("Correctness: 7\nClarity: 8\nDepth: 7\nCompleteness: 6\nFinal Score: 7\n"
                "Strength: Specific.\nWeakness: No numbers.\nImprovement: Explain the cost.\n"
                "Evidence Depth: repeated reads | Explains workload.\n"
                "Evidence Clarity: invented phrase | Should be dropped.")
    monkeypatch.setattr(evaluator, "call_llm", evaluate)
    response = client.post("/session/replay-compare", json={
        "question": original["question"], "old_answer": original["answer"],
        "old_scores": original["scores"], "old_final_score": original["final_score"],
        "new_answer": "I cached repeated reads to reduce database load.", "answer_type": "technical"
    })
    response.raise_for_status()
    data = response.json()
    assert data["new_feedback"]["improvement"] == "Explain the cost."
    assert data["new_scores"]["depth"] == 7
    assert list(data["new_evidence"]) == ["depth"]
    report = client.post(f"/session/{sid}/report").json()
    assert report["total_questions"] == 1
    assert report["transcript"][0]["answer"] == original["answer"]
    assert report["overall_score"] == 3


def test_job_match_returns_actual_projects():
    client = TestClient(app)
    result = client.post("/ats-score", data={"text": "Skills: Python\nProjects: Python map service"})
    assert "Python map service" in result.json()["projects"]


def test_export_includes_original_attempt_and_rubric():
    import io
    from pypdf import PdfReader

    client = TestClient(app)
    sid = client.post("/session/start", json={}).json()["session_id"]
    original = dict(question="Why batch?", answer="To reduce query overhead.", round_type="technical",
                    scores={"depth": 7}, final_score=7, session_id=sid,
                    feedback={"strength": "Direct", "weakness": "Thin", "improvement": "Explain cost"})
    client.post("/session/add-interaction", json=original).raise_for_status()
    response = client.get(f"/session/{sid}/report/pdf")
    pdf = PdfReader(io.BytesIO(response.content))
    text = " ".join(page.extract_text() for page in pdf.pages)
    assert "ReflectAI" in text and original["answer"] in text and "Depth" in text
