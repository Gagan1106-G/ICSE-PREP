"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Pause,
  Play,
  Send
} from "lucide-react";
import { DIFFICULTY_META, type DifficultyLevel } from "@/lib/utils";

export function TimedTestClient({
  attemptId,
  paperTitle,
  difficulty,
  totalMarks,
  durationMins,
  sections,
  initialAnswers
}: {
  attemptId: string;
  paperTitle: string;
  difficulty: DifficultyLevel;
  totalMarks: number;
  durationMins: number;
  sections: any[];
  initialAnswers: Record<string, string>;
}) {
  const router = useRouter();
  const totalSeconds = Math.max(60, durationMins * 60);
  const [remainingSecs, setRemainingSecs] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const [activeSecIdx, setActiveSecIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running || submitting) return;
    const id = setInterval(() => {
      setRemainingSecs((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, submitting]);

  const totalQuestions = useMemo(
    () => sections.reduce((sum, s) => sum + (s.questions?.length || 0), 0),
    [sections]
  );

  const answeredCount = useMemo(
    () => Object.values(answers).filter((v) => String(v || "").trim().length > 0).length,
    [answers]
  );

  function formatCountdown(secs: number) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
  }

  async function handleSubmit() {
    setSubmitting(true);
    setRunning(false);
    setError(null);
    try {
      const timeTakenSecs = Math.max(1, totalSeconds - remainingSecs);
      const res = await fetch(`/api/exam-centre/tests/${encodeURIComponent(attemptId)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, time_taken_secs: timeTakenSecs })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not grade test");
      router.push(`/exam-centre/reports?attempt=${encodeURIComponent(attemptId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
      setSubmitting(false);
    }
  }

  const activeSection = sections[activeSecIdx] || sections[0];
  const diffMeta = DIFFICULTY_META[difficulty] || DIFFICULTY_META.medium;
  const timerTone =
    remainingSecs <= 300
      ? "bg-rose-600 text-white"
      : remainingSecs <= 900
        ? "bg-amber-500 text-white"
        : "bg-slate-900 text-white";

  return (
    <div className="space-y-5">
      {/* Sticky Exam Control Bar */}
      <div className="glass-panel sticky top-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 shadow-lg">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${diffMeta.badgeClass}`}>
              {diffMeta.label}
            </span>
            <span className="text-xs font-bold text-slate-600">
              {answeredCount} / {totalQuestions} answered • {totalMarks} marks
            </span>
          </div>
          <h1 className="mt-1 text-base font-extrabold text-slate-900">{paperTitle}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold ${timerTone}`}>
            <Clock className="h-4 w-4" />
            <span className="font-mono text-sm">{formatCountdown(remainingSecs)}</span>
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="rounded-md bg-white/20 p-1 hover:bg-white/30"
              title={running ? "Pause timer" : "Resume timer"}
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="btn-primary text-xs"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Grading Paper...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Submit &amp; Grade Paper
              </>
            )}
          </button>
        </div>
      </div>

      {remainingSecs === 0 && !submitting && (
        <div className="flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 ring-1 ring-rose-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Time is up! Submit your paper now for step-wise ICSE grading.
          </span>
          <button type="button" onClick={handleSubmit} className="btn-primary py-1.5 text-xs">
            Submit Now
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
          {error}
        </div>
      )}

      {/* Section Switcher Tabs */}
      {sections.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sections.map((sec, idx) => (
            <button
              key={sec.section}
              type="button"
              onClick={() => setActiveSecIdx(idx)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeSecIdx === idx
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white/80 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
              }`}
            >
              {sec.section} ({sec.section_marks_label || `${sec.offered_marks}m`})
            </button>
          ))}
        </div>
      )}

      {/* Active Section Questions */}
      {activeSection && (
        <div className="space-y-4">
          <div className="glass-card rounded-2xl px-5 py-3">
            <h2 className="text-sm font-extrabold uppercase text-slate-900">
              {activeSection.section}
            </h2>
            <p className="text-xs text-slate-600">{activeSection.instructions}</p>
          </div>

          {activeSection.shared_passage && (
            <div className="glass-card rounded-2xl border-l-4 border-l-brand-600 bg-white/90 p-5 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-brand-700">
                Reading Passage
              </p>
              {activeSection.shared_passage}
            </div>
          )}

          {(activeSection.questions || []).map((q: any) => {
            const val = answers[q.id] || "";
            const isMcq = Array.isArray(q.options) && q.options.length > 0 && Number(q.marks) <= 1;

            return (
              <div key={q.id} className="glass-card rounded-3xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      Q{String(q.question_number || "").replace(/^q+/i, "")}.
                    </span>
                    {q.chapter_name && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {q.chapter_name}
                      </span>
                    )}
                    {val.trim().length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> Answered
                      </span>
                    )}
                  </div>
                  <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                    [{q.marks}]
                  </span>
                </div>

                <p className="mt-2 whitespace-pre-line text-sm text-slate-900">{q.question_text}</p>

                {Array.isArray(q.diagram_signed_urls) && q.diagram_signed_urls.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {q.diagram_signed_urls.map((url: string, idx: number) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`Diagram for Q${q.question_number}`}
                        className="max-h-52 rounded-xl border border-slate-200 bg-white p-2 object-contain"
                      />
                    ))}
                  </div>
                )}

                {isMcq ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt: string, idx: number) => {
                      const selected = val === opt;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                            selected
                              ? "border-brand-500 bg-brand-50 font-bold text-brand-900 ring-2 ring-brand-200"
                              : "border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={Number(q.marks) >= 10 ? 10 : Number(q.marks) >= 3 ? 5 : 3}
                    value={val}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={
                      Number(q.marks) >= 10
                        ? "Write your complete Java program / structured solution here..."
                        : "Write your step-wise answer with formula, substitution & final unit..."
                    }
                    className="glass-input mt-3 font-mono text-xs"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
