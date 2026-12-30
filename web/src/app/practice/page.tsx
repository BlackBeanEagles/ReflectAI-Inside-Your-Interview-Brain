"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as api from "@/lib/api";
import { reconcile, verifyReport, type Checkpoint } from "@/lib/recovery";
import { useSharedResume } from "@/lib/resume-context";
import { useAuth } from "@/lib/auth-context";
import {
  friendlyError,
  isAbortError,
  useAbortSignal,
  useHealth,
  useResultFocus,
  useSlowRequest,
} from "@/lib/hooks";
import { announce } from "@/lib/announce";
import type { CleanedResume, EvaluateResponse, ReportResponse, VoiceAnalysis } from "@/lib/types";
import {
  Alert,
  Card,
  PrimaryButton,
  ProgressTrack,
  ROUND_LABEL,
  RoundBadge,
  RoundProgress,
  ScorePanel,
  SecondaryButton,
  TextArea,
  Thinking,
} from "@/components/ui";
import ReportView from "@/components/ReportView";
import AnswerPacing from "@/components/AnswerPacing";
import ScoreVerdict from "@/components/ScoreVerdict";
import { ResumePicker } from "@/components/ResumePicker";
import RoundExplorer from "@/components/RoundExplorer";
import Link from "next/link";
import { AIOrb, InterviewStatus, AudioWaveform, type OrbState } from "@/components/AIOrb";
import { Brand } from "@/components/Brand";
import { useLearning } from "@/lib/learning";
import { label, guidance } from "@/lib/rubric";
import Retry, { EvidenceNotes } from "@/components/Retry";
import { mission } from "@/lib/growth";
import { usePageTitle } from "@/lib/hooks";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Check,
  Download,
  Lightbulb,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  TriangleAlert,
  Volume2,
} from "lucide-react";

const ROLE_PRESETS = [
  "Backend Engineer",
  "Frontend Engineer",
  "Full-Stack Engineer",
  "Data Scientist",
  "Data Analyst",
  "DevOps / SRE",
  "Mobile Developer",
  "QA / Test Engineer",
  "Product Manager",
  "General Software Engineer",
];

const LANGUAGE_PRESETS = [
  "English",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Hindi",
  "Mandarin Chinese",
  "Japanese",
  "Arabic",
];

type Phase = "setup" | "interview" | "report";

type FetchOpts = {
  count: number;
  round: string;
  difficulty: string;
  scoreHist: number[];
  stressC: number;
  used: string[];
  cleanedOverride?: CleanedResume;
  sessionOverride?: string;
  roleOverride?: string | null;
  focusOverride?: string;
  langOverride?: string | null;
};

// An interview is a long, expensive thing to build: ten model round-trips
// and however long the person spent writing each answer. Losing it to an
// accidental refresh, a phone backgrounding the tab, or a mis-hit browser
// back is the worst thing this app can do to someone, so the in-progress
// session is mirrored to localStorage.
//
// The resume FILE is deliberately not stored -- a File can't be serialised
// and isn't needed once the backend has parsed it. `cleaned` (the parsed
// skills/projects/experience) is what every later request actually uses.
const DRAFT_KEY = "reflectai_interview_draft";
type Draft = {
  session: string;
  position: number;
  answer: string;
  pending?: api.AddInteractionPayload;
  evaluation?: EvaluateResponse;
};

const SESSION_KEY = "reflectinterview_session_v1";

type PersistedSession = {
  sessionId: string;
  cleaned: CleanedResume;
  count: number;
  round: string;
  difficulty: string;
  scoreHistory: number[];
  stressCount: number;
  usedSkills: string[];
  askedQuestions: string[];
  currentQuestion: string | null;
  storedCount: number;
  role: string;
  language: string;
  interviewComplete: boolean;
  completionNotice: string;
  limit?: number;
  hrScores?: number;
  evaluated?: boolean;
  level?: string;
  focus?: string;
  owner?: number;
};

function AudioPreview({ blob }: { blob: Blob }) {
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (player.current) player.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <audio className="max-w-full h-10" ref={player} controls aria-label="Review recording" />;
}

function InterviewSessionInner() {
  usePageTitle("Interview practice — ReflectAI");
  const { token, user, loading: authLoading } = useAuth();
  const workspace = useLearning()!;
  const { role, setRole, level, setLevel, jobDescription, setJobDescription } = workspace;
  const [MAX_QUESTIONS, setLimit] = useState(10);
  const [hrScores, setHrScores] = useState(0);
  const [useFocus, setUseFocus] = useState(true);
  const [activeFocus, setActiveFocus] = useState("");
  const [pendingSave, setPendingSave] = useState<api.AddInteractionPayload>();
  const [saveWarning, setSaveWarning] = useState("");
  const [missedSave, setMissedSave] = useState(false);
  const [keepDraft, setKeepDraft] = useState(false);
  const [draftIssue, setDraftIssue] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [recoveryError, setRecoveryError] = useState("");
  const [micPending, setMicPending] = useState(false);
  const mounted = useRef(true);
  const { health } = useHealth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const selected = searchParams.get("focus");
  const focusSkill = selected && Object.hasOwn(guidance, selected) ? selected : workspace.next?.key;

  // A reset-password email currently links to /?reset_token=... (see
  // reset-password/page.tsx for why) -- catch that here and forward it to
  // the real page instead of showing the interview setup screen underneath.
  useEffect(() => {
    const resetToken = searchParams.get("reset_token");
    if (resetToken) router.replace(`/reset-password?token=${encodeURIComponent(resetToken)}`);
  }, [searchParams, router]);

  const storageEnabled = health?.storage === "postgres";

  // ── Setup phase state ──────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>("setup");
  const { lastResume } = useSharedResume();
  const matched = searchParams.get("from") === "match" && jobDescription.trim() ? lastResume : null;
  const [resumeMethod, setResumeMethod] = useState<"paste" | "upload">(matched?.method ?? "paste");
  const [resumeText, setResumeText] = useState(matched?.text ?? "");
  const [resumeFile, setResumeFile] = useState<File | null>(matched?.file ?? null);

  const [language, setLanguage] = useState("English");
  const [storeConsent, setStoreConsent] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupLoading, setSetupLoading] = useState(false);
  const setupSlow = useSlowRequest(setupLoading, 5000);

  // ── Interview phase state ──────────────────────────────────────────────
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [cleaned, setCleaned] = useState<CleanedResume | null>(null);
  const [count, setCount] = useState(0);
  const [round, setRound] = useState("hr");
  const [difficulty, setDifficulty] = useState("medium");
  const [scoreHistory, setScoreHistory] = useState<number[]>([]);
  const [stressCount, setStressCount] = useState(0);
  const [usedSkills, setUsedSkills] = useState<string[]>([]);
  // Every question asked so far, verbatim. used_skills only steers which
  // skill gets picked; without the questions themselves the generator
  // re-asks the same thing about the same project in different words.
  const [askedQuestions, setAskedQuestions] = useState<string[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<string | null>(null);
  const [transitionMessage, setTransitionMessage] = useState<string | null>(null);
  const [interviewComplete, setInterviewComplete] = useState(false);
  const [completionNotice, setCompletionNotice] = useState("");
  const [answerId, setAnswerId] = useState<string | null>(null);
  const [storedCount, setStoredCount] = useState(0);
  const [nextLoading, setNextLoading] = useState(false);
  const [interviewError, setInterviewError] = useState<string | null>(null);
  const [questionStartedAt, setQuestionStartedAt] = useState<number | null>(null);

  // ── Answer + evaluation state ──────────────────────────────────────────
  const [answer, setAnswer] = useState("");
  const [evaluated, setEvaluated] = useState(false);
  const [evalResult, setEvalResult] = useState<EvaluateResponse | null>(null);
  // Focus lands on the feedback when it arrives; without it the user is
  // left on the "Evaluate answer" button with the result rendered below.
  const evalRef = useResultFocus<HTMLDivElement>(evalResult !== null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  // ── Voice recording state ──────────────────────────────────────────────
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  function silence() {
    utterance.current = null;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }
  function readQuestion(text: string) {
    silence();
    if (speaking) return;
    if (!window.speechSynthesis) {
      setVoiceError("Question playback is unavailable in this browser.");
      return;
    }
    setVoiceError(null);
    const speech = new SpeechSynthesisUtterance(text);
    const languages: Record<string, string> = {
      English: "en",
      Spanish: "es",
      French: "fr",
      German: "de",
      Portuguese: "pt",
      Hindi: "hi",
      "Mandarin Chinese": "zh",
      Japanese: "ja",
      Arabic: "ar",
    };
    speech.lang = languages[language] || "en";
    utterance.current = speech;
    speech.onstart = () => {
      if (utterance.current === speech) setSpeaking(true);
    };
    speech.onend = () => {
      if (utterance.current === speech) setSpeaking(false);
    };
    speech.onerror = () => {
      if (utterance.current === speech) {
        setSpeaking(false);
        setVoiceError("Playback failed. You can still read the question and answer below.");
      }
    };
    window.speechSynthesis.speak(speech);
  }
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceAnalysis, setVoiceAnalysis] = useState<VoiceAnalysis | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  // ── Report phase state ─────────────────────────────────────────────────
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);

  // The exact arguments of the last question fetch, so a failed one can be
  // retried as itself rather than forcing the user to start over.
  const lastFetchOptsRef = useRef<FetchOpts | null>(null);
  const restoredRef = useRef(false);

  const nextStartSignal = useAbortSignal();
  const nextQuestionSignal = useAbortSignal();
  const nextEvalSignal = useAbortSignal();
  const nextReportSignal = useAbortSignal();

  // ── Setup: start interview ─────────────────────────────────────────────
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);
  async function handleStart() {
    setSetupError(null);
    const hasInput =
      (resumeMethod === "paste" && resumeText.trim()) || (resumeMethod === "upload" && resumeFile);
    if (!hasInput) {
      setSetupError("Please paste your résumé, upload a PDF or choose a sample.");
      return;
    }
    if (jobDescription.length > 10000) {
      setSetupError("Shorten the job posting to 10,000 characters.");
      return;
    }
    const signal = nextStartSignal();
    setSetupLoading(true);
    try {
      const langValue = language !== "English" ? language : null;
      const roleValue = role.trim() || null;
      const focus = useFocus ? (focusSkill ?? "") : "";
      setActiveFocus(focus);

      const { session_id } = await api.startSession(
        { store_consent: storeConsent, language: langValue },
        token,
        signal,
      );
      const { cleaned: cleanedData } = await api.parseResume(
        {
          text: resumeMethod === "paste" ? resumeText.trim() : undefined,
          file: resumeMethod === "upload" ? resumeFile! : undefined,
          sessionId: session_id,
        },
        signal,
        token,
      );

      if (!cleanedData.skills.length && !cleanedData.projects.length && !cleanedData.experience.length) {
        setSetupError(
          "No résumé sections found. Paste text with Skills, Projects or Experience headings, or use a sample.",
        );
        return;
      }
      workspace.setProfile(cleanedData);
      setSessionId(session_id);
      setCleaned(cleanedData);
      setPhase("interview");

      // Fetch the first question immediately, same as the setup->interview
      // transition in the Streamlit app.
      await fetchNextQuestion({
        count: 0,
        round: "hr",
        difficulty: "medium",
        scoreHist: [],
        stressC: 0,
        used: [],
        cleanedOverride: cleanedData,
        sessionOverride: session_id,
        focusOverride: focus,
        roleOverride: roleValue,
        langOverride: langValue,
      });
    } catch (err) {
      if (isAbortError(err)) return;
      setSetupError(friendlyError(err));
    } finally {
      if (!signal.aborted) setSetupLoading(false);
    }
  }

  const roleValueRef = useRef<string | null>(null);
  const langValueRef = useRef<string | null>(null);

  // Restore an interrupted interview once, on mount. State updates happen
  // inside a callback rather than the effect body, which is what
  // react-hooks/set-state-in-effect wants and matches auth-context.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    // A microtask, NOT requestAnimationFrame. rAF is throttled to zero
    // whenever the tab is not painting, so a session restored into a
    // background or unfocused tab would silently never happen -- exactly the
    // failure that made the old score count-up display a wrong number. The
    // deferral only exists to satisfy react-hooks/set-state-in-effect, and a
    // microtask satisfies it just as well while always running. Same pattern
    // as history/page.tsx.
    Promise.resolve().then(() => {
      // The guard is claimed here rather than in the effect body: StrictMode
      // mounts, unmounts and remounts in development, and a guard set on the
      // way in would block the second mount from ever restoring.
      if (cancelled || restoredRef.current) return;
      restoredRef.current = true;

      let raw: string | null = null;
      try {
        raw = localStorage.getItem(SESSION_KEY);
      } catch {
        return; // private mode / blocked storage -- nothing to restore
      }
      if (!raw) return;
      try {
        const saved: PersistedSession = JSON.parse(raw);
        if (!saved.sessionId || !saved.cleaned || saved.owner !== user?.id) return;
        setLimit(saved.limit ?? 10);
        setHrScores(saved.hrScores ?? Math.min(2, saved.scoreHistory?.length ?? 0));
        setLevel(saved.level ?? "");
        setActiveFocus(saved.focus ?? "");
        setEvaluated(!!saved.evaluated);
        setRecovering(!!saved.evaluated);
        let interrupted: api.AddInteractionPayload | undefined;
        try {
          const draft: Draft | null = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
          if (
            draft &&
            draft.session === saved.sessionId &&
            draft.position === saved.count &&
            typeof draft.answer === "string" &&
            !saved.interviewComplete
          ) {
            setKeepDraft(true);
            const pending = draft.pending;
            if (
              saved.evaluated &&
              pending &&
              pending.session_id === saved.sessionId &&
              pending.expected_count === saved.storedCount &&
              pending.question === saved.currentQuestion &&
              pending.answer === draft.answer.trim() &&
              draft.evaluation
            ) {
              interrupted = pending;
              setPendingSave(pending);
              setSaveWarning("The previous save was interrupted.");
              setEvalResult(draft.evaluation);
              setAnswer(draft.answer);
              setRecovering(false);
            } else if (!saved.evaluated && draft.answer) {
              setAnswer(draft.answer);
              setRestoredDraft(true);
            }
          }
        } catch {
          /* The profile recovery flow can still continue. */
        }
        if (!saved.currentQuestion && !saved.interviewComplete)
          setInterviewError("Question generation was interrupted. Retry to continue.");
        setCheckpoint({
          ...saved,
          storedCount: saved.storedCount ?? 0,
          scoreHistory: saved.scoreHistory ?? [],
          pending: interrupted,
        });
        setSessionId(saved.sessionId);
        setCleaned(saved.cleaned);
        setCount(saved.count);
        setRound(saved.round);
        setDifficulty(saved.difficulty);
        setScoreHistory(saved.scoreHistory ?? []);
        setStressCount(saved.stressCount ?? 0);
        setUsedSkills(saved.usedSkills ?? []);
        setAskedQuestions(saved.askedQuestions ?? []);
        setCurrentQuestion(saved.currentQuestion);
        setStoredCount(saved.storedCount ?? 0);
        setRole(saved.role === "None" ? "" : (saved.role ?? ""));
        setLanguage(saved.language ?? "English");
        setInterviewComplete(saved.interviewComplete ?? false);
        setCompletionNotice(saved.completionNotice ?? "");
        roleValueRef.current = saved.role && saved.role !== "None" ? saved.role : null;
        langValueRef.current = saved.language && saved.language !== "English" ? saved.language : null;
        setQuestionStartedAt(Date.now());
        setPhase("interview");
      } catch {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          /* nothing useful to do if storage is unavailable */
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id, setRole, setLevel]);

  useEffect(() => {
    if (!checkpoint) return;
    const controller = new AbortController();
    const { signal } = controller;
    api
      .getSession(checkpoint.sessionId, token, signal)
      .then((history) => {
        if (signal.aborted) return;
        const restored = reconcile(checkpoint, history);
        if (restored) {
          setStoredCount(restored.count);
          setAnswer(restored.answer);
          setAnswerId(restored.id);
          setEvalResult(restored.evaluation);
          setPendingSave(undefined);
          setSaveWarning("");
          setRecovering(false);
        } else if (!checkpoint.pending && checkpoint.scoreHistory.length > history.count) {
          setMissedSave(true);
        }
        setCheckpoint(null);
      })
      .catch((error) => {
        if (signal.aborted) return;
        if (error instanceof api.ApiError) {
          if (error.status === 404)
            return setRecoveryError(
              "This interview expired or the server restarted. Its answers are no longer available in the live session.",
            );
          if ([401, 403].includes(error.status))
            return setRecoveryError("Sign in with the account that started this interview to continue.");
        }
        setRecoveryError(friendlyError(error));
      });
    return () => controller.abort();
  }, [checkpoint, token]);

  // Mirror the live interview to storage. Only writes during the interview
  // phase -- the setup screen has nothing worth restoring, and the report
  // is regenerated from the server-side session anyway.
  useEffect(() => {
    if (checkpoint || phase !== "interview" || !sessionId || !cleaned) return;
    const snapshot: PersistedSession = {
      limit: MAX_QUESTIONS,
      hrScores,
      evaluated,
      level,
      focus: activeFocus,
      owner: user?.id,
      sessionId,
      cleaned,
      count,
      round,
      difficulty,
      scoreHistory,
      stressCount,
      usedSkills,
      askedQuestions,
      currentQuestion,
      storedCount,
      role,
      language,
      interviewComplete,
      completionNotice,
    };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot));
    } catch {
      // Recovery also needs the matching interview handle.
      queueMicrotask(() => setDraftIssue(true));
    }
  }, [
    checkpoint,
    MAX_QUESTIONS,
    hrScores,
    evaluated,
    level,
    activeFocus,
    user?.id,
    phase,
    sessionId,
    cleaned,
    count,
    round,
    difficulty,
    scoreHistory,
    stressCount,
    usedSkills,
    askedQuestions,
    currentQuestion,
    storedCount,
    role,
    language,
    interviewComplete,
    completionNotice,
  ]);

  // Drafts are opt-in and stay in this tab, separate from account storage.
  useEffect(() => {
    if (checkpoint || phase !== "interview" || !sessionId) return;
    let active = true;
    try {
      if (!keepDraft || interviewComplete) {
        sessionStorage.removeItem(DRAFT_KEY);
      } else {
        const draft: Draft = {
          session: sessionId,
          position: count,
          answer: evaluated && !pendingSave ? "" : answer,
          pending: pendingSave,
          evaluation: pendingSave && evalResult ? evalResult : undefined,
        };
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      }
    } catch {
      queueMicrotask(() => {
        if (active) setDraftIssue(true);
      });
    }
    return () => {
      active = false;
    };
  }, [
    checkpoint,
    phase,
    sessionId,
    count,
    keepDraft,
    answer,
    evaluated,
    interviewComplete,
    pendingSave,
    evalResult,
  ]);

  function clearSavedSession() {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* Storage unavailable. */
    }
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* see above */
    }
  }

  function retryLastQuestion() {
    const opts = lastFetchOptsRef.current;
    if (opts) fetchNextQuestion(opts);
    else handleNext();
  }

  async function fetchNextQuestion(opts: FetchOpts) {
    silence();
    if (pendingSave) setMissedSave(true);
    lastFetchOptsRef.current = opts;
    const activeCleaned = opts.cleanedOverride || cleaned;
    const activeSession = opts.sessionOverride || sessionId;
    if (opts.roleOverride !== undefined) roleValueRef.current = opts.roleOverride;
    if (opts.langOverride !== undefined) langValueRef.current = opts.langOverride;
    if (!activeCleaned) return;

    const signal = nextQuestionSignal();
    setNextLoading(true);
    setInterviewError(null);
    try {
      const result = await api.nextQuestion(
        {
          count: opts.count,
          skills: activeCleaned.skills,
          projects: activeCleaned.projects,
          experience: activeCleaned.experience,
          used_skills: opts.used,
          asked_questions: askedQuestions,
          hr_scores_count: hrScores,
          experience_level: level || undefined,
          job_description: jobDescription.trim() || undefined,
          practice_focus: (opts.focusOverride ?? activeFocus).replaceAll("_", " ") || undefined,
          current_round: opts.round,
          score_history: opts.scoreHist,
          difficulty: opts.difficulty,
          stress_count: opts.stressC,
          max_questions: MAX_QUESTIONS,
          session_id: activeSession || undefined,
          role: roleValueRef.current,
          language: langValueRef.current,
        },
        signal,
        token,
      );

      if (result.should_end) {
        setInterviewComplete(true);
        setCurrentQuestion(null);
        setCompletionNotice(result.decision_reason || "");
        return;
      }
      if (result.is_error) {
        setInterviewError(result.question);
        return;
      }

      const wasHr = opts.round === "hr";
      let newUsed = opts.used;
      if (result.round === "technical") {
        newUsed = [...opts.used];
        for (const skill of activeCleaned.skills) {
          if (result.question.toLowerCase().includes(skill.toLowerCase()) && !newUsed.includes(skill)) {
            newUsed.push(skill);
          }
        }
        setUsedSkills(newUsed);
      }

      if (wasHr && result.round === "technical") {
        setTransitionMessage(
          "Let's move into the technical portion — the next questions will focus on your skills and projects in more depth.",
        );
      } else if (result.round === "stress" && opts.round !== "stress") {
        setTransitionMessage(
          "We'll switch to a short rapid-fire stretch to see how you reason under a little more time pressure.",
        );
      } else {
        setTransitionMessage(null);
      }

      setRecovering(false);
      setPendingSave(undefined);
      setConfirmSkip(false);
      setTranscript("");
      setRestoredDraft(false);
      setVoiceError(null);
      setEvalError(null);
      setCurrentQuestion(result.question);
      setAskedQuestions((prev) => [...prev, result.question]);
      // The question itself, not a summary of it -- it is short, and it is
      // the one piece of text the user cannot proceed without having read.
      announce(`${ROUND_LABEL[result.round] || result.round}, question ${result.count}. ${result.question}`);
      setRound(result.round);
      setCount(result.count);
      setDifficulty(result.difficulty);
      setStressCount(result.stress_count);
      setQuestionStartedAt(Date.now());
      setAnswer("");
      setEvaluated(false);
      setEvalResult(null);
      setVoiceAnalysis(null);
      setAudioBlob(null);
    } catch (err) {
      if (isAbortError(err)) return;
      setInterviewError(friendlyError(err));
    } finally {
      if (!signal.aborted) setNextLoading(false);
    }
  }

  // ── Voice recording ─────────────────────────────────────────────────────
  async function startRecording() {
    silence();
    setMicPending(true);
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setTranscript("");
      streamRef.current = stream;
      setVoiceAnalysis(null);
      setAudioBlob(null);
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onerror = () => {
        setVoiceError("Recording stopped unexpectedly. Try again or type your answer.");
        setRecording(false);
        setLiveStream(null);
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.onstop = () => {
        setLiveStream(null);
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setAudioBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setLiveStream(stream);
      setRecording(true);
    } catch {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setVoiceError("Couldn't access your microphone. Check browser permissions.");
    } finally {
      setMicPending(false);
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
  }

  async function transcribeRecording() {
    if (!audioBlob) return;
    setTranscribing(true);
    setVoiceError(null);
    try {
      const result = await api.transcribeAudio(audioBlob);
      if (result.is_error) {
        setVoiceError(result.text);
      } else {
        // Never replace the candidate's typed draft with a transcript.
        if (answer.trim()) setTranscript(result.text.trim());
        else {
          setAnswer(result.text);
          setVoiceAnalysis(result.voice_analysis);
        }
      }
    } catch (err) {
      setVoiceError(friendlyError(err));
    } finally {
      setTranscribing(false);
    }
  }

  async function saveEvaluated(payload: api.AddInteractionPayload) {
    setPendingSave(payload);
    try {
      const receipt = await api.addInteraction(payload, token);
      if (receipt.count !== storedCount + 1)
        throw new Error("The number of answers changed. Check the original tab before continuing.");
      setAnswerId(payload.session_id + "-" + payload.expected_count);
      setStoredCount((c) => c + 1);
      setSaveWarning("");
      setPendingSave(undefined);
    } catch (err) {
      setSaveWarning(friendlyError(err));
    }
  }

  async function retrySave() {
    if (!pendingSave || locked || !health?.indexed_saves) return;
    setEvalLoading(true);
    try {
      await saveEvaluated(pendingSave);
    } finally {
      setEvalLoading(false);
    }
  }

  // ── Evaluate answer ──────────────────────────────────────────────────────
  async function handleEvaluate() {
    if (
      !answer.trim() ||
      !currentQuestion ||
      !sessionId ||
      evaluated ||
      locked ||
      confirmReset ||
      confirmFinish
    )
      return;
    silence();
    const signal = nextEvalSignal();
    setEvalLoading(true);
    setEvalError(null);
    try {
      const langValue = language !== "English" ? language : null;
      const result = await api.evaluateAnswer(
        {
          question: currentQuestion,
          answer: answer.trim(),
          answer_type: round,
          language: langValue,
        },
        signal,
      );
      if (result.error) {
        setEvalError(result.feedback.weakness || "Scoring failed. Try again.");
        return;
      }
      if (round === "hr") setHrScores((n) => Math.min(2, n + 1));
      setAnswerId(null);
      setEvalResult(result);
      setEvaluated(true);
      if (!result.error) {
        // Score plus the single most actionable line. The full breakdown
        // stays on screen to be read rather than recited.
        announce(
          `Scored ${result.final_score.toFixed(1)} out of 10. ` +
            `Improvement: ${result.feedback.improvement}`,
        );
      }

      const responseTime = questionStartedAt ? (Date.now() - questionStartedAt) / 1000 : undefined;
      if (!result.error) {
        // The score goes into local history FIRST, outside the persistence
        // call. It used to sit inside the try below, after the await -- so
        // whenever saving failed (and that catch is deliberately silent),
        // the score was silently dropped.
        //
        // That is not a cosmetic loss: score_history is what the backend's
        // decide_next_step reads to compute avg_score, and avg_score is the
        // sole trigger for the stress round. A dropped history meant
        // avg_score stayed None and the stress round could never fire no
        // matter how the candidate actually performed -- the interview
        // silently stopped adapting. Interview logic must not depend on a
        // best-effort storage call.
        setScoreHistory((h) => [...h, result.final_score]);

        await saveEvaluated({
          session_id: sessionId,
          expected_count: storedCount,
          question: currentQuestion,
          answer: answer.trim(),
          round_type: round,
          scores: result.scores,
          final_score: result.final_score,
          feedback: result.feedback,
          evidence: result.evidence,
          practice_signal: result.practice_signal,
          response_time_seconds: responseTime,
          voice_analysis: voiceAnalysis || undefined,
        });
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setEvalError(friendlyError(err));
    } finally {
      if (!signal.aborted) setEvalLoading(false);
    }
  }

  function handleSkip() {
    if (!confirmSkip && (answer.trim() || audioBlob)) {
      setConfirmSkip(true);
      return;
    }
    setConfirmSkip(false);
    fetchNextQuestion({
      count,
      round,
      difficulty,
      scoreHist: scoreHistory,
      stressC: stressCount,
      used: usedSkills,
    });
  }

  function handleNext() {
    fetchNextQuestion({
      count,
      round,
      difficulty,
      scoreHist: scoreHistory,
      stressC: stressCount,
      used: usedSkills,
    });
  }

  async function handleGenerateReport() {
    if (!sessionId) return;
    const signal = nextReportSignal();
    setReportLoading(true);
    setReportError(null);
    try {
      const result = await api.generateReport(sessionId, token, signal, storedCount);
      verifyReport(result, storedCount);
      workspace.addReport(
        { report: result, session_id: sessionId, created_at: new Date().toISOString() },
        cleaned,
      );
      clearSavedSession();
      silence();
      setReport(result);
      setPhase("report");
    } catch (err) {
      if (isAbortError(err)) return;
      setReportError(friendlyError(err));
    } finally {
      if (!signal.aborted) setReportLoading(false);
    }
  }

  async function handleDownloadPdf() {
    if (!sessionId) return;
    setPdfLoading(true);
    try {
      const blob = await api.downloadReportPdf(sessionId, token);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `interview_report_${sessionId.slice(0, 8)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setReportError(friendlyError(err));
    } finally {
      setPdfLoading(false);
    }
  }

  function handleResetInterview() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    silence();
    setCheckpoint(null);
    setRecoveryError("");
    setRecovering(false);
    setHrScores(0);
    setSaveWarning("");
    setMissedSave(false);
    setKeepDraft(false);
    setDraftIssue(false);
    setRestoredDraft(false);
    setConfirmSkip(false);
    setPendingSave(undefined);
    setTranscript("");
    setInterviewError(null);
    setEvalError(null);
    setVoiceError(null);
    setConfirmReset(false);
    setConfirmFinish(false);
    clearSavedSession();
    setPhase("setup");
    setSessionId(null);
    setCleaned(null);
    setCount(0);
    setRound("hr");
    setDifficulty("medium");
    setScoreHistory([]);
    setStressCount(0);
    setUsedSkills([]);
    setAskedQuestions([]);
    setCurrentQuestion(null);
    setTransitionMessage(null);
    setInterviewComplete(false);
    setCompletionNotice("");
    setStoredCount(0);
    setAnswer("");
    setEvaluated(false);
    setEvalResult(null);
    setVoiceAnalysis(null);
    setAudioBlob(null);
    setReport(null);
    setReportError(null);
  }

  const locked = evalLoading || nextLoading || reportLoading || recording || transcribing || micPending;
  // ── Render: report phase ────────────────────────────────────────────────
  if (phase === "report" && report) {
    return (
      <div className="ri-enter space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="ri-eyebrow">Session complete</p>
            <h1 className="ri-display mt-1 text-3xl">Interview report</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/overview" className="quiet-action">
              Overview
            </Link>
            <SecondaryButton onClick={handleDownloadPdf} disabled={pdfLoading}>
              <Download size={15} strokeWidth={1.75} aria-hidden />
              {pdfLoading ? "Preparing…" : "Download PDF"}
            </SecondaryButton>
            <SecondaryButton onClick={handleResetInterview}>
              <RotateCcw size={15} strokeWidth={1.75} aria-hidden />
              New interview
            </SecondaryButton>
          </div>
        </div>
        {reportError && <Alert kind="error">{reportError}</Alert>}
        <Card>
          <ReportView report={report} sessionId={sessionId ?? undefined} language={language} />
        </Card>
      </div>
    );
  }

  // ── Render: interview phase ─────────────────────────────────────────────
  if (phase === "interview") {
    if (checkpoint)
      return (
        <div className="interview-room mx-auto max-w-2xl space-y-5">
          <Brand />
          <Card>
            <h1 className="editorial mb-4 text-2xl">Resume your interview</h1>
            {!recoveryError ? (
              <Thinking label="Checking your saved answers…" />
            ) : (
              <div className="space-y-4">
                <Alert kind="error">{recoveryError}</Alert>
                {answer && (
                  <label className="block text-sm">
                    Copy your draft before starting over
                    <textarea
                      className="mt-2 block w-full rounded-ri-control border border-ri-border p-3"
                      rows={5}
                      readOnly
                      value={answer}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                )}
                {confirmReset ? (
                  <>
                    <p>Discard the interview from this browser{answer ? " and clear this draft" : ""}?</p>
                    <div className="flex flex-wrap gap-3">
                      <SecondaryButton onClick={() => setConfirmReset(false)}>Go back</SecondaryButton>
                      <PrimaryButton onClick={handleResetInterview}>Discard and start over</PrimaryButton>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <PrimaryButton
                      onClick={() => {
                        setRecoveryError("");
                        setCheckpoint({ ...checkpoint });
                      }}
                    >
                      Check again
                    </PrimaryButton>
                    <SecondaryButton onClick={() => setConfirmReset(true)}>Start over</SecondaryButton>
                    <Link href="/history" className="quiet-action">
                      View history
                    </Link>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      );
    const pending = reportLoading
      ? "Writing report"
      : evalLoading
        ? "Evaluating"
        : nextLoading
          ? "Preparing question"
          : micPending
            ? "Requesting access"
            : transcribing
              ? "Transcribing"
              : "";
    const state: OrbState = recording
      ? "listening"
      : pending
        ? "processing"
        : speaking
          ? "responding"
          : voiceError || evalError || interviewError || reportError
            ? "error"
            : "idle";
    const orb = (
      <InterviewStatus
        key={count}
        state={state}
        note={pending || (evaluated && state === "idle" ? "Feedback ready" : undefined)}
        startedAt={evaluated || pending || !currentQuestion ? null : questionStartedAt}
      />
    );
    return (
      <div className="interview-room ri-enter space-y-5" data-persona={round}>
        <div className="flex items-center justify-between gap-3 border-b border-ri-border pb-4">
          <Brand />
          <span className="text-xs text-ri-text-mute">
            {role || "Mock interview"} · {language}
            {health?.api === "ok" ? " · Connected" : ""}
          </span>
        </div>
        {activeFocus && <p className="text-sm text-ri-text-mute">Practice focus · {label(activeFocus)}</p>}
        {missedSave && !pendingSave && (
          <Alert kind="error">
            An answer could not be saved. Your report will only include the {storedCount} confirmed answers.
            Check the report before starting another interview.
          </Alert>
        )}
        {reportError && !interviewComplete && <Alert kind="error">{reportError}</Alert>}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="ri-title text-lg tabular-nums">
                {count ? "Question " + count : "Preparing"}
                <span className="font-normal text-ri-text-mute">{count ? " of " + MAX_QUESTIONS : "…"}</span>
              </h1>
              <p className="mt-0.5 text-xs text-ri-text-mute">
                {storedCount} answer{storedCount !== 1 ? "s" : ""} saved to this session
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {/* Answers are already scored and stored server-side by this
                  point, so refusing to hand over the report until all ten
                  questions are done was withholding something already paid
                  for. Reset was the only other exit, and it destroys them. */}
              {storedCount > 0 && !interviewComplete && (
                <SecondaryButton
                  onClick={() => {
                    setConfirmReset(false);
                    setConfirmFinish(true);
                  }}
                  disabled={locked}
                >
                  {reportLoading ? "Generating…" : "End interview"}
                </SecondaryButton>
              )}
              <SecondaryButton
                disabled={locked}
                onClick={() => {
                  setConfirmFinish(false);
                  setConfirmReset(true);
                }}
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden />
                Reset
              </SecondaryButton>
            </div>
          </div>

          {/* Reset throws away every answer given so far and there is no undo.
              It sat one click away from a button labelled with an icon, next
              to the button people actually want. Irreversible actions get a
              confirm step. */}
          {/* Finishing early is not destructive the way Reset is -- the answers
              survive -- but it does end the interview on one click and build
              the report from a partial session. Same confirm shape as Reset,
              and it names the number so the trade is explicit. */}
          {confirmFinish && (
            <Card>
              <p className="text-sm">
                <b>Finish now?</b>{" "}
                <span className="text-ri-text-mute">
                  {`You've saved ${storedCount} of ${MAX_QUESTIONS} — your report will be built from just those.`}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <PrimaryButton onClick={handleGenerateReport} disabled={locked}>
                  {reportLoading ? "Generating…" : "Finish and get my report"}
                </PrimaryButton>
                <SecondaryButton onClick={() => setConfirmFinish(false)} disabled={locked}>
                  Keep going
                </SecondaryButton>
              </div>
            </Card>
          )}

          {confirmReset && (
            <Card className="border-ri-stress/30">
              <p className="text-sm">
                <b>Discard this interview?</b>{" "}
                <span className="text-ri-text-mute">
                  {scoreHistory.length > 0
                    ? `${scoreHistory.length} answered question${scoreHistory.length !== 1 ? "s" : ""} will leave this screen. Records you opted to save will remain.`
                    : "You'll go back to the setup screen and start over."}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <SecondaryButton onClick={handleResetInterview} disabled={locked} className="!text-ri-stress">
                  Discard and start over
                </SecondaryButton>
                <SecondaryButton onClick={() => setConfirmReset(false)}>Keep going</SecondaryButton>
                {storedCount > 0 && (
                  <PrimaryButton onClick={handleGenerateReport} disabled={locked}>
                    {reportLoading ? "Generating…" : "Finish and get my report"}
                  </PrimaryButton>
                )}
              </div>
            </Card>
          )}
          {/* Turns "how much longer is this?" from a guess into a glance --
              and the bar takes the round's colour, so the escalation into
              technical and stress is visible in the chrome, not just the badge. */}
          <RoundProgress current={count} total={MAX_QUESTIONS} round={round} />
        </div>

        {(confirmFinish || confirmReset) && reportLoading && orb}
        {!confirmReset && !confirmFinish && (
          <>
            {transitionMessage && (
              <Alert kind="info">
                <span>{transitionMessage}</span>
              </Alert>
            )}

            {(!currentQuestion || interviewError || interviewComplete) && !recovering && orb}
            {interviewComplete ? (
              <Card>
                <Alert kind="success">
                  {storedCount > 0
                    ? "Your interview is complete. Generate your report to review your answers."
                    : "No answers were saved in this interview."}
                </Alert>
                <div className="mt-4">
                  {storedCount > 0 ? (
                    <PrimaryButton onClick={handleGenerateReport} disabled={locked}>
                      {reportLoading ? "Generating report…" : "Generate final report"}
                    </PrimaryButton>
                  ) : (
                    <SecondaryButton onClick={handleResetInterview}>
                      No saved answers · Start over
                    </SecondaryButton>
                  )}
                </div>
                {reportError && (
                  <div className="mt-3">
                    <Alert kind="error">{reportError}</Alert>
                  </div>
                )}
              </Card>
            ) : interviewError ? (
              /* A dead end here used to cost the whole interview: the only way
             out of a failed question was Reset, which discards every answer
             already given. Retrying re-runs the same request. */
              <Card>
                <Alert kind="error">{interviewError}</Alert>
                <div className="mt-4 flex flex-wrap gap-2">
                  <PrimaryButton onClick={retryLastQuestion} disabled={locked}>
                    {nextLoading ? "Retrying…" : "Try again"}
                  </PrimaryButton>
                  {storedCount > 0 && (
                    <SecondaryButton onClick={handleGenerateReport} disabled={locked}>
                      {reportLoading ? "Generating…" : `Finish with ${storedCount} answered`}
                    </SecondaryButton>
                  )}
                </div>
              </Card>
            ) : nextLoading && !currentQuestion ? (
              <Card>
                <Thinking
                  label={
                    count === 0
                      ? "Reading your resume… the first question takes longest while the model warms up."
                      : "Writing the next question…"
                  }
                />
                <div className="mt-4">
                  <ProgressTrack />
                </div>
              </Card>
            ) : recovering ? (
              <Card>
                <p className="mb-4">
                  This question was evaluated. Continue to the next question or review any saved answers.
                </p>
                <PrimaryButton disabled={locked} onClick={handleNext}>
                  Next question
                </PrimaryButton>
              </Card>
            ) : currentQuestion ? (
              <Card key={count} className="ri-enter question-card">
                <div className="question-stage">
                  {orb}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <RoundBadge round={round} />
                      {/* Disclosure belongs in the room, not only on the landing
                    page. By the time someone is three questions deep and
                    being scored, the marketing copy is long gone -- and this
                    is exactly the point where a persona can quietly start
                    reading as a person. */}
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ri-text-mute">
                        <Sparkles size={12} strokeWidth={1.75} aria-hidden />
                        AI interviewer ·{" "}
                        {round === "hr"
                          ? "Recruiter"
                          : round === "technical"
                            ? "Technical lead"
                            : "Rapid-fire coach"}
                      </span>
                    </div>
                    <h2 className="question">{currentQuestion}</h2>
                    <p className="round-nudge">
                      {round === "hr"
                        ? "Describe your part in one specific situation."
                        : round === "technical"
                          ? "Explain your choice, its cost and the alternative."
                          : "Give the short answer first, then a reason."}
                    </p>
                    <button
                      disabled={locked}
                      onClick={() => readQuestion(currentQuestion)}
                      className="ri-focus mt-3 flex items-center gap-1.5 text-sm text-ri-text-mute transition-colors hover:text-ri-text"
                    >
                      <Volume2 size={15} strokeWidth={1.75} aria-hidden />
                      {speaking ? "Stop playback" : "Listen to the question"}
                    </button>
                  </div>
                </div>

                {!evaluated ? (
                  <>
                    <div className="mt-5 space-y-3">
                      <TextArea
                        label="Your answer"
                        value={answer}
                        onChange={(v) => {
                          if (!evalLoading && !nextLoading && !transcribing) {
                            setAnswer(v);
                            setConfirmSkip(false);
                          }
                        }}
                        placeholder="Type your answer, or record it below…"
                        rows={4}
                        onSubmit={() => {
                          if (!evaluated && !locked && answer.trim()) handleEvaluate();
                        }}
                        hint={
                          <>
                            Press{" "}
                            <kbd className="rounded border border-ri-border bg-ri-surface-alt px-1 font-sans">
                              Ctrl
                            </kbd>
                            {" + "}
                            <kbd className="rounded border border-ri-border bg-ri-surface-alt px-1 font-sans">
                              Enter
                            </kbd>
                            {" to submit."}
                          </>
                        }
                      />

                      <label className="draft-opt">
                        <input
                          type="checkbox"
                          checked={keepDraft}
                          disabled={locked}
                          onChange={(e) => {
                            setKeepDraft(e.target.checked);
                            setRestoredDraft(false);
                          }}
                        />
                        Recover my draft and pending save on refresh in this tab
                      </label>
                      {draftIssue && (
                        <Alert kind="error">
                          Browser recovery is unavailable. Copy your answer before refreshing.
                        </Alert>
                      )}
                      {restoredDraft && (
                        <p className="hint" role="status">
                          Draft restored. Review it before submitting.
                        </p>
                      )}
                      <AnswerPacing text={answer} />

                      <div className="flex flex-wrap items-center gap-2">
                        {!recording ? (
                          <SecondaryButton disabled={locked} onClick={startRecording}>
                            <Mic size={15} strokeWidth={1.75} aria-hidden />
                            {micPending ? "Requesting microphone…" : "Record answer"}
                          </SecondaryButton>
                        ) : (
                          <SecondaryButton onClick={stopRecording} className="!text-ri-stress">
                            {/* Recording is the one genuinely live state in the app,
                          so it is the one thing that pulses continuously. */}
                            <Square
                              size={13}
                              strokeWidth={1.75}
                              className="ri-rec"
                              fill="currentColor"
                              aria-hidden
                            />
                            Stop recording
                          </SecondaryButton>
                        )}
                        {recording && liveStream && <AudioWaveform stream={liveStream} />}
                        {audioBlob && !recording && (
                          <>
                            <span className="hint" role="status">
                              {voiceAnalysis
                                ? "Transcript ready · review the text before submitting."
                                : "Recording complete · listen back or transcribe to edit."}
                            </span>
                            <AudioPreview blob={audioBlob} />
                          </>
                        )}
                        {audioBlob && !recording && (
                          <SecondaryButton onClick={transcribeRecording} disabled={locked}>
                            {transcribing ? "Transcribing…" : "Transcribe into answer"}
                          </SecondaryButton>
                        )}
                      </div>

                      {transcript && (
                        <div className="transcript-review" role="region" aria-label="Recording transcript">
                          <p className="ri-eyebrow" role="status">
                            Transcript ready · your draft is unchanged
                          </p>
                          <blockquote>{transcript}</blockquote>
                          <div className="flex gap-2 flex-wrap">
                            <SecondaryButton
                              disabled={locked}
                              onClick={() => {
                                setAnswer((prev) => [prev.trimEnd(), transcript].filter(Boolean).join("\n"));
                                setTranscript("");
                              }}
                            >
                              Append transcript
                            </SecondaryButton>
                            <SecondaryButton disabled={locked} onClick={() => setTranscript("")}>
                              Keep typed answer
                            </SecondaryButton>
                          </div>
                        </div>
                      )}
                      {voiceError && <Alert kind="error">{voiceError}</Alert>}
                      {voiceAnalysis && (
                        <p className="text-xs leading-relaxed text-ri-text-mute">
                          {voiceAnalysis.filler_words.filler_count} filler word
                          {voiceAnalysis.filler_words.filler_count !== 1 ? "s" : ""} (
                          {(voiceAnalysis.filler_words.filler_ratio * 100).toFixed(0)}% of words)
                          {voiceAnalysis.pace &&
                            ` · ${voiceAnalysis.pace.words_per_minute.toFixed(0)} wpm (${voiceAnalysis.pace.pace_label})`}
                          {voiceAnalysis.pauses &&
                            ` · ${voiceAnalysis.pauses.pause_count} pause${voiceAnalysis.pauses.pause_count !== 1 ? "s" : ""}`}
                          {` · delivery estimate ${voiceAnalysis.confidence.confidence_score.toFixed(1)}/10`}
                          {" · based on the original recording and transcript."}
                        </p>
                      )}
                    </div>

                    {/* Stacked below sm: side by side the primary label wraps to two
                  lines on a 375px screen and stretches Skip to match. */}
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <PrimaryButton
                        onClick={handleEvaluate}
                        disabled={locked || !answer.trim()}
                        className="w-full sm:w-auto"
                      >
                        {evalLoading ? "Evaluating…" : "Evaluate answer"}
                      </PrimaryButton>
                      <SecondaryButton onClick={handleSkip} disabled={locked} className="w-full sm:w-auto">
                        {nextLoading && !evalLoading
                          ? "Skipping…"
                          : confirmSkip
                            ? "Discard and skip"
                            : "Skip"}
                      </SecondaryButton>
                    </div>

                    {confirmSkip && (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <p role="status" className="hint">
                          Skipping discards your draft and recording.
                        </p>
                        <SecondaryButton disabled={locked} onClick={() => setConfirmSkip(false)}>
                          Keep answering
                        </SecondaryButton>
                      </div>
                    )}
                    {/* Skipping used to grey the button out for several seconds with
                  no other change on screen -- the question stayed put, so
                  nothing said a request was in flight. The Thinking card only
                  covers the case where there is no question yet. */}
                    {nextLoading && currentQuestion && (
                      <div className="mt-3">
                        <Thinking label="Writing the next question…" />
                      </div>
                    )}

                    {/* Skipping is free, but it is not neutral: a skipped question
                  produces no score, and the engine decides difficulty and
                  whether to run a stress round from score history alone.
                  Skip everything and the interview cannot adapt to you --
                  worth saying once, where the decision is being made. */}
                    {!evaluated && !nextLoading && (
                      <p className="mt-2 text-xs text-ri-text-mute">
                        Skipped questions aren&apos;t scored, so they don&apos;t shape the difficulty of what
                        comes next.
                      </p>
                    )}

                    {evalLoading && (
                      <div className="mt-3">
                        <Thinking label="Reading your answer…" />
                      </div>
                    )}

                    {evalError && (
                      <div className="mt-3">
                        <Alert kind="error">{evalError}</Alert>
                      </div>
                    )}
                  </>
                ) : (
                  <blockquote className="mt-5 border-l-2 border-ri-accent pl-4 text-sm text-ri-text-mute whitespace-pre-wrap">
                    {answer}
                  </blockquote>
                )}
                {evalResult && (
                  <div
                    ref={evalRef}
                    tabIndex={-1}
                    aria-label="Answer feedback and scores"
                    className="ri-enter mt-6 space-y-5 border-t border-ri-border pt-5 outline-none"
                  >
                    <div className="review-heading">
                      <h2 className="editorial">Answer review</h2>
                      <span className="hint" role="status">
                        {evalLoading
                          ? "Saving answer…"
                          : pendingSave
                            ? "Save unconfirmed"
                            : "Saved to this session"}{" "}
                        · estimates out of 10
                      </span>
                    </div>
                    {pendingSave && !evalLoading && (
                      <Alert kind="error">
                        <p>We couldn’t confirm the save. {saveWarning}</p>
                        <p className="my-2">
                          Your feedback is here. Continuing may leave this answer out of your report.
                        </p>
                        {health?.indexed_saves && (
                          <SecondaryButton disabled={locked} onClick={retrySave}>
                            Retry save
                          </SecondaryButton>
                        )}
                      </Alert>
                    )}
                    <div className="review-scores">
                      <ScorePanel label="Overall" score={evalResult.final_score} />
                      {Object.entries(evalResult.scores).map(([dim, val]) => (
                        <ScorePanel key={dim} label={label(dim)} score={val} />
                      ))}
                    </div>
                    <dl className="ri-stagger space-y-3">
                      <FeedbackLine Icon={Check} label="What worked" tone="var(--ri-good-line)">
                        {evalResult.feedback.strength}
                      </FeedbackLine>
                      <FeedbackLine Icon={TriangleAlert} label="What was missing" tone="var(--ri-warn-line)">
                        {evalResult.feedback.weakness}
                      </FeedbackLine>
                      <FeedbackLine Icon={Lightbulb} label="Try this next" tone="var(--ri-accent)">
                        {evalResult.feedback.improvement}
                      </FeedbackLine>
                    </dl>

                    <EvidenceNotes evidence={evalResult.evidence} answer={answer.trim()} />
                    {answerId && (
                      <details className="room-retry">
                        <summary>Revise this answer now</summary>
                        <p className="hint">
                          Optional practice only. The interview continues with your original score.
                        </p>
                        <Retry
                          key={answerId}
                          open
                          id={answerId}
                          item={{ question: currentQuestion, answer: answer.trim(), round, ...evalResult }}
                          language={language}
                        />
                      </details>
                    )}
                    <ScoreVerdict
                      key={currentQuestion}
                      sessionId={sessionId}
                      question={currentQuestion}
                      round={round}
                      score={evalResult.final_score}
                      token={token}
                    />

                    <PrimaryButton onClick={handleNext} disabled={locked}>
                      {nextLoading
                        ? "Loading…"
                        : count >= MAX_QUESTIONS
                          ? "Complete interview"
                          : "Next question"}
                      <ArrowRight size={15} strokeWidth={1.75} aria-hidden />
                    </PrimaryButton>
                  </div>
                )}
              </Card>
            ) : null}
          </>
        )}
      </div>
    );
  }

  // ── Render: setup phase ─────────────────────────────────────────────────
  return (
    <div className="setup ri-enter space-y-6">
      <div>
        <p className="ri-eyebrow mb-2">Interview practice</p>
        <h1 className="ri-display">Set up your interview</h1>
        <p className="mt-3 text-sm text-ri-text-mute">
          Bring a résumé or use a sample. You can type or record each answer.
        </p>
      </div>
      <Card>
        <fieldset disabled={setupLoading} className="setup-grid min-w-0">
          <div>
            <div className="form-grid mb-6">
              <label>
                Target role
                <input
                  placeholder="Choose or type a role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  list="roles"
                  maxLength={120}
                />
                <datalist id="roles">
                  {ROLE_PRESETS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </label>
              <label>
                Interview length
                <select value={MAX_QUESTIONS} onChange={(e) => setLimit(Number(e.target.value))}>
                  <option value={2}>Warm-up · 2 behavioural questions</option>
                  <option value={5}>Short · up to 5 questions</option>
                  <option value={10}>Full · up to 10 questions</option>
                </select>
              </label>
            </div>
            {setupError && (
              <div className="mb-4">
                <Alert kind="error">{setupError}</Alert>
              </div>
            )}

            <ResumePicker
              method={resumeMethod}
              onMethodChange={setResumeMethod}
              text={resumeText}
              onTextChange={setResumeText}
              file={resumeFile}
              onFileChange={setResumeFile}
              label="Your resume"
              onSample={(sampleRole) => {
                if (ROLE_PRESETS.includes(sampleRole)) setRole(sampleRole);
              }}
            />

            <details className="my-5 border-y border-ri-border py-4">
              <summary className="font-medium text-sm">
                Experience, language &amp; job description {jobDescription ? "· posting added" : ""}
              </summary>
              <div className="form-grid my-4">
                <label>
                  Experience
                  <select value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="">Use résumé context</option>
                    {["Student", "New graduate", "Early career", "Mid-level", "Senior", "Lead"].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Interview language
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {LANGUAGE_PRESETS.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
              </div>
              <TextArea
                rows={4}
                label="Job description (optional)"
                value={jobDescription}
                onChange={setJobDescription}
                hint="The interviewer uses the first 1,600 characters to tailor questions. Remove sensitive details."
              />
            </details>
          </div>
          <div className="brief">
            <div className="coaching space-y-3">
              <div className="brief-heading">
                <AIOrb state={setupLoading ? "processing" : "idle"} />
                <div>
                  <p className="ri-eyebrow">Your briefing</p>
                  <strong>{role || "Mock interview"}</strong>
                </div>
              </div>
              <div className="brief-items">
                <span>{language}</span>
                <span>Up to {MAX_QUESTIONS} questions</span>
              </div>
              <p className="sr-only">Interview details</p>
              <p className="text-sm">
                {MAX_QUESTIONS === 2
                  ? "Two behavioural questions on your experience. Focus on your actions and the result."
                  : "Start with two behavioural questions. A technical lead will explore your projects. A short pressure round may follow if technical scores dip."}{" "}
                You can finish after one saved answer.
              </p>
              {focusSkill && useFocus && (
                <div className="mission-summary">
                  <b>{mission(focusSkill).title}</b>
                  <p>{mission(focusSkill).exercise}</p>
                </div>
              )}
              {focusSkill && (
                <label className="text-sm flex items-center gap-2">
                  <input type="checkbox" checked={useFocus} onChange={(e) => setUseFocus(e.target.checked)} />
                  Focus on {label(focusSkill)} {selected ? "for this interview" : "from your last practice"}
                </label>
              )}
            </div>
            {storageEnabled && user && (
              <label className="flex items-start gap-2 mt-4 text-sm">
                <input
                  type="checkbox"
                  checked={storeConsent}
                  onChange={(e) => setStoreConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Save my résumé, answers and report to my account for later review.</span>
              </label>
            )}

            <div className="mt-6">
              <p className="hint mb-3">
                This browser keeps your parsed profile and current question for recovery. A recording is sent
                to Groq only when you choose to transcribe it.
              </p>
              <PrimaryButton onClick={handleStart} disabled={setupLoading || authLoading} className="w-full">
                {setupLoading ? "Parsing resume…" : "Start interview"}
              </PrimaryButton>
              {/* This is the request that actually meets the cold start: it is
              the first call a visitor makes, and the API sleeps when idle.
              The rest of the flow explains the wait through <Thinking>,
              which isn't rendered here -- the button carries the loading
              state on this screen -- so the note has to be explicit. */}
              {setupSlow && (
                <p className="ri-enter mt-2.5 text-xs text-ri-text-mute">
                  The server sleeps when idle and is starting back up — this first request can take up to a
                  minute. Reloading restarts the wait, so it&apos;s worth sitting through.
                </p>
              )}
            </div>
          </div>
        </fieldset>
      </Card>
      <details>
        <summary className="mb-3 text-sm font-medium">Explore sample questions by round</summary>
        <RoundExplorer />
      </details>
    </div>
  );
}

/** One line of per-answer feedback. The icon and rule are tinted so
 *  strength / weakness / improvement are separable at a glance instead of
 *  three identical paragraphs of body text. */
function FeedbackLine({
  Icon,
  label,
  tone,
  children,
}: {
  Icon: LucideIcon;
  label: string;
  tone: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon size={15} strokeWidth={2} className="mt-0.5 shrink-0" style={{ color: tone }} aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs font-semibold" style={{ color: tone }}>
          {label}
        </dt>
        <dd className="mt-0.5 text-sm leading-relaxed text-ri-text-mute">{children}</dd>
      </div>
    </div>
  );
}

export default function InterviewSessionPage() {
  return (
    <Suspense fallback={null}>
      <InterviewSessionInner />
    </Suspense>
  );
}
