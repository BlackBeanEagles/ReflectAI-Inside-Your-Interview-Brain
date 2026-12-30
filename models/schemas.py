"""
API contracts — request and response schemas.
Defines the data structures for all interview-related API endpoints.

Using Pydantic for automatic type validation and clear error messages.
All API routes must use these models to ensure consistency.

Schemas:
    ResumeParseResponse                        — Week 2 Day 1+2 resume pipeline
    TechnicalQuestionRequest / Response        — Week 2 Day 3+4 technical agent
    NextQuestionRequest / NextQuestionResponse — Week 2 Day 5+6+7 orchestrated flow
    EvaluateRequest / EvaluateResponse         — Week 3 Days 1–4 evaluation engine
    SessionStartResponse                       — Week 3 Day 5 session management
    AddInteractionRequest                      — Week 3 Day 5 interaction storage
    SessionHistoryResponse                     — Week 3 Day 5 history retrieval
    GenerateReportRequest                      — Week 3 Day 6 report generation
    ReportResponse                             — Week 3 Day 6 final report output
"""

from typing import Annotated, Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator



# ─── Week 2 Day 1+2 — Resume Pipeline ────────────────────────────────────────

class ResumeParseResponse(BaseModel):
    """
    Output schema for /parse-resume.
    Returns both the raw parsed data and the cleaned/normalized data.

    raw:     direct output from resume_parser (may contain duplicates, aliases)
    cleaned: output after data_cleaner normalization (deduplicated, standardized)
    """
    raw: dict
    cleaned: dict


class ATSKeywordItem(BaseModel):
    # keyword is the normalised matching key (singular, synonyms folded) and
    # can read oddly -- "redi" for Redis. label is how the posting wrote it,
    # and found_as is how the résumé wrote it, for highlighting. Both are
    # optional so older clients and stored reports still validate.
    keyword: str
    weight: float
    label: Optional[str] = None
    found_as: List[str] = Field(default_factory=list)


class ATSFormatCheck(BaseModel):
    name: str
    passed: bool
    detail: str


class ATSCategory(BaseModel):
    """One of the 7 weighted scoring categories — see services/ats_scorer.py."""
    key: str
    label: str
    weight: int
    score: float
    checks: List[ATSFormatCheck]


class ATSImprovementItem(BaseModel):
    priority: str          # "high" / "medium" / "low"
    category: str
    action: str
    reason: str
    estimated_gain: float  # overall score points this fix would recover, derived exactly (see ats_scorer.py)
    effort: str


class ATSKeywordImportance(BaseModel):
    keyword: str
    label: Optional[str] = None
    weight: float
    importance_pct: float
    matched: bool


class ATSSectionScore(BaseModel):
    section: str
    score: float  # 0-10


class ATSScoreResponse(BaseModel):
    """
    Output schema for /ats-score.

    Every field traces back to something concrete — deterministic keyword
    overlap, weighted category scoring, and format checks, never an
    LLM-estimated number. The single exception is recruiter_take, which is
    explicitly optional, non-deterministic LLM output and is never part of
    the numeric score. See services/ats_scorer.py for the scoring method.
    """
    overall_score: float
    rating: str
    has_job_description: bool
    categories: List[ATSCategory]
    matched_keywords: List[ATSKeywordItem]
    missing_keywords: List[ATSKeywordItem]
    keyword_importance: List[ATSKeywordImportance]
    section_ranking: List[ATSSectionScore]
    improvement_plan: List[ATSImprovementItem]
    recruiter_take: Optional[str] = None
    methodology: str
    projects: List[str] = Field(default_factory=list)


# ─── Predicted Interview Questions ──────────────────────────────────────────

class PredictedQuestionItem(BaseModel):
    """One predicted interview question — a prep-list item, not a live
    session question. See services/question_predictor.py."""
    category: str  # "hr" | "technical" | "behavioral"
    question: str
    prep_tip: str


class PredictQuestionsResponse(BaseModel):
    """Output schema for /predict-questions."""
    questions: List[PredictedQuestionItem]
    # What the user actually asked for. The generator drops duplicate and
    # malformed lines, so len(questions) is regularly below this -- the UI
    # needs both numbers to explain the gap instead of quietly showing a
    # smaller number than the slider the user just set.
    requested: int = 0
    error: bool = False
    message: str = ""


class AnswerFeedbackRequest(BaseModel):
    """Input schema for /session/answer-feedback -- one verdict on one score."""
    session_id: str
    verdict: Literal["fair", "unfair"]
    question: Optional[str] = None
    round_type: Optional[str] = None
    final_score: Optional[float] = None
    # Free text is optional and capped. It exists so "unfair" can say why,
    # which is the only part of this signal that is actually actionable.
    note: Optional[str] = Field(default=None, max_length=500)


class AnswerFeedbackResponse(BaseModel):
    """Output schema for /session/answer-feedback."""
    success: bool = True
    stored: bool = False
    message: str = ""


# ─── Week 2 Day 3+4 — Technical Agent ────────────────────────────────────────

class TechnicalQuestionRequest(BaseModel):
    """
    Input schema for /technical-question.
    Accepts cleaned resume data (skills required, projects optional).
    """
    skills: List[str] = []
    projects: List[str] = []


class TechnicalQuestionResponse(BaseModel):
    """
    Output schema for /technical-question.
    Returns a single context-aware or skill-based technical question.
    """
    question: str


class StressQuestionRequest(BaseModel):
    """
    Input schema for /stress-question.
    Generates one rapid-fire Week 4 stress-round question.
    """
    skills: List[str] = []
    difficulty: str = "medium"
    question_type: Optional[str] = None


class StressQuestionResponse(BaseModel):
    """Output schema for /stress-question."""
    question: str
    round: str = "stress"
    question_type: str
    difficulty: str
    is_error: bool = False


class DecisionRequest(BaseModel):
    """
    Input schema for /decide-next.
    Runs the Week 4 decision engine without generating a question.
    """
    current_round: str = "hr"
    count: int = 0
    score_history: List[float] = []
    difficulty: str = "medium"
    stress_count: int = 0
    max_questions: int = 10


class DecisionResponse(BaseModel):
    """Output schema for /decide-next."""
    round: str
    agent: str
    difficulty: str
    question_count: int
    stress_count: int
    average_score: Optional[float] = None
    last_score: Optional[float] = None
    should_end: bool = False
    reason: str


# ─── Week 2 Day 5+6+7 — Stateful Interview Orchestrator ──────────────────────

class NextQuestionRequest(BaseModel):
    """
    Input schema for /next-question.

    The frontend holds the session state and sends it with each request.
    This keeps the API stateless while the frontend manages progression.

    count:        How many questions have been asked so far (starts at 0).
    skills:       Cleaned skills from the parsed resume.
    projects:     Cleaned project names from the parsed resume.
    experience:   Cleaned experience entries from the parsed resume.
    used_skills:  Skills already asked about — used to prevent repetition.
    asked_questions: The questions already asked, verbatim. used_skills only
                  controls which skill is picked; without the questions
                  themselves the model re-asks the same thing reworded.
    current_round: Current flow state: hr, technical, stress, or end.
    score_history: Evaluated final scores used by adaptive difficulty.
    difficulty:    Current adaptive difficulty.
    stress_count:  Stress questions already asked.
    max_questions: Hard cap for the interview flow.
    session_id:    Optional — when set, server loads session history for Week 5 cognitive nudges.
    """
    count: int = 0
    skills: List[str] = []
    projects: List[str] = []
    experience: List[str] = []
    used_skills: List[str] = []
    asked_questions: List[str] = []
    practice_focus: Optional[str] = Field(None, max_length=80)
    experience_level: Optional[str] = Field(None, max_length=60)
    job_description: Optional[str] = Field(None, max_length=10000)
    hr_scores_count: Optional[int] = Field(None, ge=0, le=2)
    current_round: str = "hr"
    score_history: List[float] = []
    difficulty: str = "medium"
    stress_count: int = 0
    max_questions: int = 10
    session_id: Optional[str] = None
    # Optional industry/role preset (e.g. "Backend Engineer", "Data Analyst")
    # biasing HR/technical/stress question content toward that domain.
    # None behaves exactly as before this feature existed.
    role: Optional[str] = None
    # Optional interview-content language (e.g. "Spanish"). None means English.
    language: Optional[str] = None


class NextQuestionResponse(BaseModel):
    """
    Output schema for /next-question.

    question:  The generated interview question.
    round:     Current round — "hr" or "technical".
    count:     Updated question count after this question.
    is_error:  True if the LLM or system returned an error.
    difficulty: Current adaptive difficulty.
    question_type: Stress question type or standard.
    agent: Which agent generated the question.
    should_end: True when the decision engine says flow is complete.
    """
    question: str
    round: str
    count: int
    is_error: bool = False
    difficulty: str = "medium"
    question_type: str = "standard"
    agent: str = ""
    average_score: Optional[float] = None
    last_score: Optional[float] = None
    stress_count: int = 0
    should_end: bool = False
    decision_reason: str = ""
    cognitive_thinking_style: Optional[str] = None
    cognitive_suggested_tone: Optional[str] = None
    cognitive_stress_hint: Optional[str] = None


# ─── Week 3 Days 1–4 — Evaluation Engine ─────────────────────────────────────

class EvaluateRequest(BaseModel):
    """
    Input schema for /evaluate-answer.

    question:    The interview question that was asked.
    answer:      The candidate's response.
    answer_type: "technical" (default), "hr", or "stress" — selects evaluation criteria.
    coaching_hint: Optional short line from Week 5 cognitive model (personalised tone).
    """
    question: str = Field(max_length=10000)
    answer: str = Field(max_length=20000)
    answer_type: str = "technical"
    coaching_hint: Optional[str] = None
    # Optional interview-content language (e.g. "Spanish") for the feedback
    # text (strength/weakness/improvement). None means English. The
    # underlying score labels (Correctness, Clarity, ...) always stay in
    # English internally -- that's a parsing contract, not user-facing text.
    language: Optional[str] = None

    @field_validator("answer_type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        v = v.lower().strip()
        if v not in ("technical", "hr", "stress"):
            return "technical"
        return v

    @field_validator("answer")
    @classmethod
    def answer_length_cap(cls, v: str) -> str:
        # An unbounded answer gets embedded whole into the evaluation prompt —
        # a large paste inflates LLM cost/latency and, on Groq, token usage
        # against a free-tier quota shared by every visitor.
        MAX_ANSWER_CHARS = 6000
        if v and len(v) > MAX_ANSWER_CHARS:
            raise ValueError(f"Answer too long (max {MAX_ANSWER_CHARS} characters).")
        return v


class FeedbackDetail(BaseModel):
    """Structured 3-part feedback from the evaluation."""
    strength:    str
    weakness:    str
    improvement: str


class PracticeSignal(BaseModel):
    """An evaluator observation tied to one verified rubric excerpt."""
    kind: Literal["ownership", "outcome", "example", "tradeoff", "reasoning", "sequence", "coverage"]
    skill: str = Field(min_length=1, max_length=50)


class EvaluateResponse(BaseModel):
    """
    Output schema for /evaluate-answer.

    scores:      Per-dimension scores (0–10 each).
    final_score: Average of all dimension scores (0–10).
    score_label: Human-readable label — Excellent / Good / Average / Weak / Very Poor.
    feedback:    Structured feedback with strength, weakness, and improvement.
    error:       True if evaluation failed (LLM unavailable etc.).
    """
    scores:      Dict[str, float]
    final_score: float
    score_label: str
    feedback:    FeedbackDetail
    evidence:    Dict[str, Dict[str, str]] = Field(default_factory=dict)
    practice_signal: Optional[PracticeSignal] = None
    error:       bool = False


class TranscribeResponse(BaseModel):
    """Output schema for /transcribe-audio — voice input for interview answers."""
    text: str
    is_error: bool = False
    # Filler-word/pace/confidence analysis of this specific recording — see
    # services/voice_analysis.py. None when transcription failed, or when
    # analysis itself failed (never blocks returning the transcript).
    voice_analysis: Optional[Dict[str, Any]] = None


# ─── User Authentication ──────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = None

    @field_validator("email")
    @classmethod
    def _email_looks_valid(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1] or len(v) < 5:
            raise ValueError("Enter a valid email address.")
        return v

    @field_validator("password")
    @classmethod
    def _password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters.")
        return v


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def _email_looks_valid(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1] or len(v) < 5:
            raise ValueError("Enter a valid email address.")
        return v


class ForgotPasswordResponse(BaseModel):
    """
    Always returns the same generic message regardless of whether the email
    exists — a different response for 'account not found' vs 'reset email
    sent' would let an attacker enumerate registered emails. Whether the
    email was ACTUALLY sent is intentionally not revealed here; check
    server logs for the real outcome.
    """
    message: str = "If an account with that email exists, a password reset link has been sent."


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters.")
        return v


class ResetPasswordResponse(BaseModel):
    message: str = "Password updated. You can now log in with your new password."


class UserResponse(BaseModel):
    id: int
    email: str
    name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserReportItem(BaseModel):
    session_id: str
    report: dict
    created_at: str


class UserHistoryResponse(BaseModel):
    reports: List[UserReportItem]


# ─── Week 3 Day 5 — Session Management ───────────────────────────────────────

class SessionStartRequest(BaseModel):
    """
    Input for POST /session/start.

    store_consent: True only if the user explicitly opted in to having their
    resume and answers persisted to the database (see services/db.py and
    PRIVACY.md). Defaults to False — no persistence without opt-in.
    """
    store_consent: bool = False
    # Optional interview-content language (e.g. "Spanish") applied to every
    # question, evaluation, and the final report for this session. None
    # (the default) means English — the exact prior behavior. Only the
    # LLM-generated content changes; the app's own UI text is unaffected.
    language: Optional[str] = None


class SessionStartResponse(BaseModel):
    """Response from POST /session/start — returns the new session_id."""
    session_id: str


RubricScore = Annotated[float, Field(ge=0, le=10, allow_inf_nan=False)]


class AddInteractionRequest(BaseModel):
    """
    Input for POST /session/add-interaction.
    Stores one evaluated answer into the session history.
    """
    session_id: str = Field(min_length=1, max_length=128)
    expected_count: Optional[int] = Field(default=None, ge=0)
    question: str = Field(min_length=1, max_length=10000, pattern=r"\S")
    answer: str = Field(min_length=1, max_length=20000, pattern=r"\S")
    round_type: str
    scores: Dict[str, RubricScore] = Field(max_length=32)
    final_score: RubricScore
    feedback:    FeedbackDetail
    evidence:    Dict[str, Dict[str, str]] = Field(default_factory=dict)
    practice_signal: Optional[PracticeSignal] = None
    response_time_seconds: Optional[float] = None
    # Present only when this answer was recorded by voice — see
    # services/voice_analysis.py. Typed answers simply omit this.
    voice_analysis: Optional[Dict[str, Any]] = None

    @field_validator("round_type")
    @classmethod
    def validate_round(cls, v: str) -> str:
        v = v.lower().strip()
        if v not in ("hr", "technical", "stress"):
            return "technical"
        return v


class InteractionItem(BaseModel):
    """A single stored interaction inside session history."""

    model_config = ConfigDict(extra="ignore")

    question:    str
    answer:      str
    round:       str
    scores:      Dict[str, float]
    final_score: float
    feedback:    Dict[str, str]
    timestamp:   str
    response_time_seconds: Optional[float] = None
    voice_analysis: Optional[Dict[str, Any]] = None
    evidence: Dict[str, Dict[str, str]] = Field(default_factory=dict)
    practice_signal: Optional[PracticeSignal] = None


class SessionHistoryResponse(BaseModel):
    """Response from GET /session/{session_id} — full interaction history."""
    session_id:   str
    interactions: List[InteractionItem]
    count:        int


# ─── Week 3 Day 6 — Report Generation ────────────────────────────────────────

class GenerateReportRequest(BaseModel):
    """Input for POST /session/{session_id}/report — triggers report generation."""
    session_id: str


class TranscriptItem(BaseModel):
    """One answered question, as shown in the report's transcript."""
    question: str
    answer: str
    round: str
    final_score: float
    scores: Dict[str, float] = Field(default_factory=dict)
    feedback: Dict[str, str] = Field(default_factory=dict)
    evidence: Dict[str, Dict[str, str]] = Field(default_factory=dict)
    practice_signal: Optional[PracticeSignal] = None


class ReportResponse(BaseModel):
    """
    Output from POST /session/{session_id}/report — the final interview report.

    overall_score:    Average score across all questions.
    hr_score:         Average score for HR-round questions only (None if none asked).
    technical_score:  Average score for Technical-round questions only.
    stress_score:     Average score for Stress-round questions only.
    total_questions:  Number of evaluated answers in the session.
    strengths:        Unique strength statements extracted from feedback.
    weaknesses:       Unique weakness statements extracted from feedback.
    patterns:         Dimension-level pattern insights (e.g. "Consistently low Depth").
    recommendations:  Actionable next steps for the candidate.
    summary:          LLM-generated professional narrative of the session.

    Week 4 Day 6 — behavioural layer (cross-answer intelligence):
    consistency, pressure_performance, strength_patterns, weakness_patterns,
    behavior_tags, behavior_summary.
    """
    overall_score:    float
    hr_score:         Optional[float]
    technical_score:  Optional[float]
    stress_score:     Optional[float] = None
    total_questions:  int
    strengths:        List[str]
    weaknesses:       List[str]
    patterns:         List[str]
    recommendations:  List[str]
    summary:          str
    consistency:           str = ""
    pressure_performance: str = ""
    strength_patterns:    List[str] = []
    weakness_patterns:    List[str] = []
    behavior_tags:        List[str] = []
    behavior_summary:     str = ""
    cognitive: Optional[Dict[str, Any]] = None
    # Only populated for a logged-in user with at least one prior saved
    # report — a real comparison against their own history, never a
    # fabricated population statistic. See services/history_analytics.py.
    comparison: Optional[Dict[str, Any]] = None
    # Only populated when at least one answer in the session was recorded
    # by voice — aggregated filler-word/pace/confidence signals across
    # those answers. None (not zeros) for a session answered entirely by
    # typing. See services/voice_analysis.py.
    voice_insights: Optional[Dict[str, Any]] = None
    # Every question with the answer given and how it was judged. The
    # report used to be only aggregates -- a summary and lists of strengths
    # and weaknesses -- so nobody could ever reread what they actually said
    # next to the feedback on it, which is the single most useful thing a
    # practice tool can show. Saved with the report (under the same storage
    # consent as the answers themselves), so History can show it too.
    # Reports saved before this existed have none, hence the default.
    language: Optional[str] = None
    transcript: List["TranscriptItem"] = Field(default_factory=list)


# ─── Week 5 Day 5 — Counterfactual replay ────────────────────────────────────


class ReplayCompareRequest(BaseModel):
    """Input for POST /session/replay-compare — same question, old vs new answer."""

    question: str
    old_answer: str
    old_scores: Dict[str, RubricScore] = Field(max_length=32)
    old_final_score: RubricScore
    new_answer: str = Field(max_length=20000)
    language: Optional[str] = None
    answer_type: str = "technical"

    @field_validator("answer_type")
    @classmethod
    def _norm_replay_type(cls, v: str) -> str:
        v = (v or "technical").lower().strip()
        if v not in ("technical", "hr", "stress"):
            return "technical"
        return v


class ReplayCompareResponse(BaseModel):
    """Structured learning insight from comparing two answer attempts."""

    old_score: float
    new_score: Optional[float] = None
    improvement: Optional[str] = None
    changes_detected: List[str] = []
    learning_insight: str = ""
    new_evidence: Dict[str, Dict[str, str]] = Field(default_factory=dict)
    new_scores: Optional[Dict[str, float]] = None
    new_feedback: Optional[FeedbackDetail] = None
    error: bool = False


class DeleteAccountRequest(BaseModel):
    """Account deletion is irreversible, so the password is required again even
    though the request already carries a valid token."""
    password: str = Field(..., min_length=1, description="Current account password.")


class DeleteAccountResponse(BaseModel):
    message: str
    deleted: Dict[str, int] = Field(
        default_factory=dict,
        description="Rows removed per table, so the caller can show what was deleted.",
    )
