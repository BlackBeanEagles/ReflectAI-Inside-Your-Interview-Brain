"use client";
import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useAuth } from "./auth-context";
import { uniqueReports } from "./growth";
import { getAuthHistory } from "./api";
import type { ReplayResult, TranscriptItem, UserReportItem, ATSScoreResponse, CleanedResume } from "./types";
import { readJson, writeJson, remove } from "./safe-storage";
import { focusItem, goal, guidance } from "./rubric";

export type Revision = {
  id: string;
  focusKey?: string;
  original: TranscriptItem;
  answer: string;
  result: ReplayResult;
};
function useWorkspace() {
  const { token, user } = useAuth();
  const memoryKey = "reflectai_goal_" + (user?.id ?? "guest");
  type Memory = { key: string; before: number; after: number; next: string };
  const [memory, setMemory] = useState<Memory | null>(null);
  const [memoryError, setMemoryError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      const m = readJson<Memory>(memoryKey);
      if (
        active &&
        m &&
        Object.hasOwn(guidance, m.key) &&
        Object.hasOwn(guidance, m.next) &&
        Number.isFinite(m.before) &&
        Number.isFinite(m.after)
      )
        setMemory(m);
    });
    return () => {
      active = false;
    };
  }, [memoryKey]);
  function forget() {
    remove(memoryKey);
    setMemory(null);
    setMemoryError(false);
  }

  const [role, setRole] = useState("");
  const [level, setLevel] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [profile, setProfile] = useState<CleanedResume | null>(null);
  const [match, setMatch] = useState<ATSScoreResponse | null>(null);
  const [saved, setSaved] = useState<UserReportItem[]>([]);
  const [pending, setPending] = useState(!!token);
  const [unavailable, setUnavailable] = useState(false);
  const [profiles, setProfiles] = useState<Record<string, CleanedResume>>({});
  const [recent, setRecent] = useState<UserReportItem[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  useEffect(() => {
    if (!token) return;
    let active = true;
    getAuthHistory(token)
      .then((r) => {
        if (active) setSaved(r.reports);
      })
      .catch(() => {
        if (active) setUnavailable(true);
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [token]);
  const reports = uniqueReports([...recent, ...saved]);
  const [trace, setTrace] = useState("");
  const latest = reports[0];
  const focus = focusItem(latest?.report.transcript ?? []);
  const [lastRevision, setLastRevision] = useState<Revision | null>(null);
  const revision = lastRevision;
  const target = revision ? goal(revision.original, revision.focusKey) : null;
  const after = target && revision ? revision.result.new_scores?.[target.key] : undefined;
  const done = target && after != null ? after >= target.target : false;
  const next =
    revision && target
      ? done && revision.result.new_scores
        ? goal({ ...revision.original, scores: revision.result.new_scores })
        : target
      : memory && !recent.length
        ? { key: memory.next, tip: guidance[memory.next] }
        : focus
          ? goal(focus)
          : null;
  function remember() {
    if (!target || after == null || !next) return;
    const data = { key: target.key, before: target.score, after, next: next.key };
    if (writeJson(memoryKey, data)) {
      setMemory(data);
      setMemoryError(false);
    } else setMemoryError(true);
  }
  return {
    trace,
    setTrace,
    remember,
    forget,
    memory,
    memoryError,
    role,
    setRole,
    level,
    setLevel,
    jobDescription,
    setJobDescription,
    profile,
    setProfile,
    match,
    setMatch,
    reports,
    latest,
    focus,
    recent,
    revision,
    revisions,
    next,
    done,
    pending,
    unavailable,
    profiles,
    addReport: (r: UserReportItem, sessionProfile?: CleanedResume | null) => {
      setTrace("");
      if (sessionProfile)
        setProfiles((prev) =>
          Object.fromEntries([
            ...Object.entries(prev)
              .filter(([id]) => id !== r.session_id)
              .slice(-19),
            [r.session_id, sessionProfile],
          ]),
        );
      setRecent((rows) => [r, ...rows.filter((x) => x.session_id !== r.session_id)].slice(0, 20));
      setLastRevision((current) =>
        current &&
        r.report.transcript?.some(
          (it, i) =>
            current.id === r.session_id + "-" + i &&
            it.question === current.original.question &&
            it.answer === current.original.answer,
        )
          ? current
          : null,
      );
    },
    record: (r: Revision) => {
      setLastRevision(r);
      setRevisions((rows) => [r, ...rows].slice(0, 50));
    },
  };
}
const Learning = createContext<ReturnType<typeof useWorkspace> | null>(null);
function Scope({ children }: { children: ReactNode }) {
  const value = useWorkspace();
  return <Learning.Provider value={value}>{children}</Learning.Provider>;
}
export function LearningProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <Scope key={user?.id ?? "guest"}>{children}</Scope>;
}
export function useLearning() {
  return useContext(Learning);
}
