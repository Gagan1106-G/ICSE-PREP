"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Scale,
  Sparkles
} from "lucide-react";
import { DIFFICULTY_META, type DifficultyLevel } from "@/lib/utils";

export interface GradedAttemptRecord {
  id: string;
  subject_id: string;
  subject_name: string;
  paper_title: string;
  difficulty: DifficultyLevel;
  content_origin: string;
  total_marks: number;
  duration_mins: number;
  time_taken_secs: number;
  status: string;
  paper_snapshot_json: any[];
  answers_json: Record<string, string>;
  grading_json: any;
  score_obtained: number;
  percentage: number;
  started_at: string;
  submitted_at: string | null;
}

export function TestReportsClient({
  initialAttempts,
  initialSelectedId
}: {
  initialAttempts: GradedAttemptRecord[];
  initialSelectedId: string | null;
}) {
  const [attempts, setAttempts] = useState<GradedAttemptRecord[]>(initialAttempts);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [disputeQId, setDisputeQId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeLoading, setDisputeLoading] = useState(false);
  const [disputeFeedback, setDisputeFeedback] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const selected = attempts.find((a) => a.id === selectedId) || attempts[0] || null;

  function formatDuration(secs: number) {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  }

  async function handleDisputeSubmit(attemptId: string, questionId: string) {
    if (!disputeReason.trim()) return;
    setDisputeLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/exam-centre/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          question_id: questionId,
          student_reason: disputeReason.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit dispute");

      setDisputeFeedback((prev) => ({
        ...prev,
        [questionId]: `Revised to ${data.revised_marks} marks — ${data.dispute?.ai_review_notes || "Re-evaluated"}`
      }));

      setAttempts((prev) =>
        prev.map((att) => {
          if (att.id !== attemptId) return att;
          const updatedQs = (att.grading_json?.questions || []).map((g: any) =>
            g.question_id === questionId
              ? { ...g, awarded_marks: data.revised_marks }
              : g
          );
          return {
            ...att,
            score_obtained: data.new_score,
            percentage: data.new_percentage,
            grading_json: { ...att.grading_json, questions: updatedQs }
          };
        })
      );

      setDisputeQId(null);
      setDisputeReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dispute failed");
    } finally {
      setDisputeLoading(false);
    }
  }

  // Build quick lookup from question_id to full question snapshot
  const questionMap = new Map<string, any>();
  if (selected && Array.isArray(selected.paper_snapshot_json)) {
    for (const sec of selected.paper_snapshot_json) {
      for (const q of sec.questions || []) {
        questionMap.set(q.id, q);
      }
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Sidebar: Attempt History */}
      <aside className="space-y-2.5 lg:col-span-4">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
          Your Test Attempts ({attempts.length})
        </h2>
        {attempts.map((att) => {
          const isSelected = selected?.id === att.id;
          const diffMeta = DIFFICULTY_META[att.difficulty] || DIFFICULTY_META.medium;
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => setSelectedId(att.id)}
              className={`w-full rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? "border-brand-400 bg-white shadow-md ring-2 ring-brand-200/70"
                  : "border-white/80 bg-white/70 hover:bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                  {att.subject_name}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${diffMeta.badgeClass}`}
                >
                  {diffMeta.shortLabel}
                </span>
              </div>
              <p className="mt-2 text-xs font-extrabold text-slate-900 line-clamp-2">
                {att.paper_title}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs">
                {att.status === "graded" ? (
                  <span className="font-extrabold text-brand-700">
                    {att.score_obtained} / {att.total_marks} ({att.percentage}%)
                  </span>
                ) : (
                  <Link
                    href={`/exam-centre/tests/${att.id}`}
                    className="font-bold text-amber-700 underline"
                  >
                    Resume In-Progress Test →
                  </Link>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" /> {formatDuration(att.time_taken_secs || 0)}
                </span>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Right Detail: Full Graded Report Card + Mark Disputes */}
      <main className="space-y-4 lg:col-span-8">
        {selected && (
          <>
            <div className="glass-panel rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200/70">
                    <Sparkles className="h-3 w-3" />
                    AI practice grading • Step-Wise Rubric
                  </span>
                  <h2 className="mt-2 text-lg font-extrabold text-slate-900">
                    {selected.paper_title}
                  </h2>
                </div>
                <div className="rounded-2xl bg-slate-900 px-4 py-2.5 text-right text-white">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Score
                  </p>
                  <p className="text-xl font-extrabold">
                    {selected.score_obtained} / {selected.total_marks}{" "}
                    <span className="text-sm font-semibold text-sky-300">
                      ({selected.percentage}%)
                    </span>
                  </p>
                </div>
              </div>

              {/* Chapter-Wise Performance */}
              {Array.isArray(selected.grading_json?.chapter_summary) &&
                selected.grading_json.chapter_summary.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-slate-200/70 pt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Chapter-Wise Accuracy (Weakest First)
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {selected.grading_json.chapter_summary.map((ch: any) => {
                        const pct = Math.round(
                          (Number(ch.obtained) / Math.max(1, Number(ch.attempted_max))) * 100
                        );
                        return (
                          <div
                            key={ch.chapter_name}
                            className="rounded-xl bg-white/85 p-3 ring-1 ring-slate-200/70"
                          >
                            <div className="flex justify-between text-xs">
                              <span className="font-bold text-slate-800">{ch.chapter_name}</span>
                              <span className="font-extrabold text-brand-700">
                                {ch.obtained}/{ch.attempted_max} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 75
                                    ? "bg-emerald-500"
                                    : pct >= 45
                                      ? "bg-amber-500"
                                      : "bg-rose-500"
                                }`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>

            {error && (
              <div className="rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                {error}
              </div>
            )}

            {/* Question-by-Question Evaluation + Dispute Mark Button */}
            <div className="space-y-3">
              {(selected.grading_json?.questions || []).map((g: any) => {
                const snap = questionMap.get(g.question_id);
                const studentAns = selected.answers_json?.[g.question_id] || "";
                const fullMarks = Number(g.awarded_marks) >= Number(g.max_marks);
                const isDisputing = disputeQId === g.question_id;

                return (
                  <div key={g.question_id} className="glass-card rounded-3xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          Q{String(g.question_number || "").replace(/^q+/i, "")}.
                        </span>
                        {g.chapter_name && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {g.chapter_name}
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-extrabold ${
                          fullMarks
                            ? "bg-emerald-50 text-emerald-700"
                            : Number(g.awarded_marks) > 0
                              ? "bg-amber-50 text-amber-800"
                              : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {fullMarks ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5" />
                        )}
                        {g.awarded_marks} / {g.max_marks} marks
                      </span>
                    </div>

                    {snap?.question_text && (
                      <p className="mt-2 whitespace-pre-line text-xs font-medium text-slate-800">
                        {snap.question_text}
                      </p>
                    )}

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200/70">
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          Your Answer
                        </p>
                        <p className="mt-1 whitespace-pre-line font-mono text-slate-800">
                          {studentAns || "(Not attempted)"}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/60 p-3 text-xs ring-1 ring-emerald-200/70">
                        <p className="text-[10px] font-bold uppercase text-emerald-700">
                          Board Model Answer
                        </p>
                        <p className="mt-1 whitespace-pre-line text-slate-800">
                          {snap?.board_answer || "See step-wise marking scheme."}
                        </p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs text-slate-700">
                      <strong>Examiner Feedback:</strong> {g.feedback}
                    </p>

                    {disputeFeedback[g.question_id] && (
                      <div className="mt-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 ring-1 ring-indigo-200">
                        {disputeFeedback[g.question_id]}
                      </div>
                    )}

                    {!fullMarks && studentAns && (
                      <div className="mt-3 border-t border-slate-100 pt-2.5">
                        {!isDisputing ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDisputeQId(g.question_id);
                              setDisputeReason("");
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800"
                          >
                            <Scale className="h-3.5 w-3.5" />
                            Dispute Mark (Request Chief Examiner Re-Evaluation)
                          </button>
                        ) : (
                          <div className="space-y-2 rounded-2xl bg-indigo-50/60 p-3 ring-1 ring-indigo-200/70">
                            <textarea
                              rows={2}
                              value={disputeReason}
                              onChange={(e) => setDisputeReason(e.target.value)}
                              placeholder="Explain why your method or steps deserve more marks..."
                              className="glass-input text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDisputeSubmit(selected.id, g.question_id)}
                                disabled={disputeLoading || !disputeReason.trim()}
                                className="btn-primary py-1.5 text-xs"
                              >
                                {disputeLoading ? (
                                  <>
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Re-Evaluating...
                                  </>
                                ) : (
                                  "Submit Dispute"
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDisputeQId(null)}
                                className="btn-secondary py-1.5 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
