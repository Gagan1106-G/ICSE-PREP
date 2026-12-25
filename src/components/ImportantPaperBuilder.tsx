"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flame,
  Gauge,
  Loader2,
  Lock,
  Pause,
  Play,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X
} from "lucide-react";
import type { GeneratedImportantPaper } from "@/lib/blueprint";
import { DIFFICULTY_META, type DifficultyLevel } from "@/lib/utils";
import type { Subject } from "@/types/database";

function formatQLabel(num: string): string {
  const cleaned = String(num || "")
    .trim()
    .replace(/^(?:question\s*|q+\.?\s*)+/i, "")
    .replace(/\.$/, "")
    .trim();
  return `Q${cleaned}.`;
}

export function ImportantPaperBuilder({
  subjects,
  activeSubjectId,
  totalPapersForView
}: {
  subjects: Subject[];
  activeSubjectId: string | null;
  totalPapersForView: number;
}) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    activeSubjectId || subjects[0]?.id || ""
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("medium");
  const [loadingMode, setLoadingMode] = useState<"official_compiled" | "ai_pattern_paper" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [paper, setPaper] = useState<GeneratedImportantPaper | null>(null);

  // Full paper viewer state — strictly defaults to Exam Mode (answers hidden)
  const [paperMode, setPaperMode] = useState<"exam" | "practice">("exam");
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (activeSubjectId) {
      setSelectedSubjectId(activeSubjectId);
    }
  }, [activeSubjectId]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!paper) return;
    const prev = document.title;
    document.title = paper.title;
    return () => {
      document.title = prev;
    };
  }, [paper]);

  function formatTime(secs: number) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
  }

  async function generatePaper(mode: "official_compiled" | "ai_pattern_paper") {
    if (!selectedSubjectId) {
      setError("Please select a subject first.");
      return;
    }
    setLoadingMode(mode);
    setError(null);
    try {
      const res = await fetch("/api/exam-centre/important-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject_id: selectedSubjectId, mode, difficulty })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate paper");
      setPaper(data.paper);
      setPaperMode("exam");
      setOpenSolutions({});
      setElapsedSeconds(0);
      setTimerRunning(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate question paper");
    } finally {
      setLoadingMode(null);
    }
  }

  function toggleAllSolutions(expand: boolean) {
    if (!paper || paperMode !== "practice") return;
    if (!expand) {
      setOpenSolutions({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const sec of paper.sections) {
      for (const q of sec.questions) {
        next[q.id] = true;
      }
    }
    setOpenSolutions(next);
  }

  const depthBadge =
    totalPapersForView >= 4
      ? {
          text: `${totalPapersForView} uploaded papers — Strong Multi-Year Pattern Depth`,
          cls: "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
        }
      : {
          text: `${totalPapersForView} uploaded paper${totalPapersForView === 1 ? "" : "s"} — Upload 4–5 papers + Specimen Paper for richest pattern accuracy`,
          cls: "bg-amber-50 text-amber-800 ring-amber-200/80"
        };

  return (
    <section className="space-y-4">
      {/* Builder Control Card */}
      <div className="glass-panel no-print relative overflow-hidden rounded-3xl border-brand-200/80 bg-gradient-to-br from-brand-50/80 via-white/90 to-indigo-50/75 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                <FileSpreadsheet className="h-3.5 w-3.5 text-sky-300" />
                Full Important Question Paper Generator
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${depthBadge.cls}`}
              >
                {depthBadge.text}
              </span>
            </div>

            <h2 className="text-lg font-extrabold text-slate-900">
              Generate a Complete Board-Pattern Paper of Important Questions
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-600">
              Mirrors the exact deduplicated section &amp; marks blueprint of your subject. Pick{" "}
              <strong>Easy</strong>, <strong>Medium</strong>, or{" "}
              <strong className="text-rose-700">Hard (Board Challenge)</strong> to control question
              difficulty.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:min-w-[330px]">
            {!activeSubjectId && subjects.length > 0 && (
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs font-bold text-slate-800 shadow-sm outline-none focus:border-brand-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    Subject Blueprint: {s.name}
                  </option>
                ))}
              </select>
            )}

            {/* Easy / Medium / Hard Selector */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white/90 p-1 ring-1 ring-slate-200">
              {(["easy", "medium", "hard"] as DifficultyLevel[]).map((level) => {
                const active = difficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setDifficulty(level)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? level === "hard"
                          ? "bg-rose-600 text-white shadow-sm"
                          : level === "easy"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {level === "hard" ? (
                      <Flame className="h-3 w-3" />
                    ) : (
                      <Gauge className="h-3 w-3" />
                    )}
                    {DIFFICULTY_META[level].shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => generatePaper("official_compiled")}
                disabled={loadingMode !== null}
                className="btn-dark flex-1 text-xs"
              >
                {loadingMode === "official_compiled" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Compiling...
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" />
                    Official Paper
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => generatePaper("ai_pattern_paper")}
                disabled={loadingMode !== null}
                className="btn-primary flex-1 text-xs"
              >
                {loadingMode === "ai_pattern_paper" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    2027 AI Paper
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/70">
            {error}
          </div>
        )}
      </div>

      {/* Rendered Full Board-Pattern Important Question Paper */}
      {paper && (
        <div className="printable-paper glass-card overflow-hidden rounded-3xl border-2 border-brand-200/80 bg-white/95 shadow-xl">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/90 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setPaperMode("exam");
                    setOpenSolutions({});
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    paperMode === "exam"
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Exam Mode
                </button>
                <button
                  type="button"
                  onClick={() => setPaperMode("practice")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    paperMode === "practice"
                      ? "bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Practice Mode
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                <Clock className="h-3.5 w-3.5 text-brand-600" />
                <span className="font-mono">{formatTime(elapsedSeconds)}</span>
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="ml-1 rounded-md bg-slate-100 p-1 text-slate-700 hover:bg-slate-200"
                >
                  {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setElapsedSeconds(0);
                  }}
                  className="rounded-md bg-slate-100 p-1 text-slate-700 hover:bg-slate-200"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {paperMode === "practice" && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleAllSolutions(true)}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    Expand All Answers
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAllSolutions(false)}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    Collapse Answers
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary py-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5 text-brand-600" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setPaper(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="border-b-2 border-slate-900/10 bg-white px-6 py-6 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {paper.content_origin === "official_cisce" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  100% Official Past CISCE Questions • Compiled by Importance
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI practice — pattern-based (2027 Practice Blueprint)
                </span>
              )}
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
                  (DIFFICULTY_META[paper.difficulty] || DIFFICULTY_META.medium).badgeClass
                }`}
              >
                {(DIFFICULTY_META[paper.difficulty] || DIFFICULTY_META.medium).label}
              </span>
            </div>

            <h3 className="mt-3 text-xl font-extrabold uppercase tracking-tight text-slate-900">
              {paper.title}
            </h3>
            <p className="mx-auto mt-1 max-w-2xl text-xs text-slate-600">{paper.subtitle}</p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs font-bold text-slate-800">
              <span>Maximum Marks: {paper.total_marks}</span>
              <span>
                Time Allowed: {Math.floor(paper.duration_mins / 60)} hr{" "}
                {paper.duration_mins % 60 > 0 ? `${paper.duration_mins % 60} mins` : ""}
              </span>
              <span>
                Blueprint Ref: {paper.reference_blueprint_title} ({paper.total_papers_analyzed}{" "}
                paper{paper.total_papers_analyzed === 1 ? "" : "s"} analyzed)
              </span>
            </div>
          </div>

          <div className="space-y-8 p-6 sm:p-8">
            {paper.sections.map((sec) => (
              <div key={sec.section} className="space-y-4">
                <div className="border-b-2 border-slate-900/15 pb-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-base font-extrabold uppercase tracking-wide text-slate-900">
                      {sec.section}
                    </h4>
                    <span className="text-xs font-bold text-slate-600">
                      ({sec.section_marks_label})
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs italic text-slate-600">{sec.instructions}</p>
                </div>

                <div className="space-y-4">
                  {sec.questions.map((q) => {
                    const isOpen = paperMode === "practice" && Boolean(openSolutions[q.id]);
                    return (
                      <div
                        key={q.id}
                        className="paper-question-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-slate-900">
                              {formatQLabel(q.question_number)}
                            </span>
                            {q.chapter_name && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                {q.chapter_name}
                                {q.topic_name ? ` → ${q.topic_name}` : ""}
                              </span>
                            )}
                            {q.source_year && (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                CISCE {q.source_year}
                              </span>
                            )}
                            {q.is_competency_based && (
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                Competency
                              </span>
                            )}
                          </div>

                          <span className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-white">
                            [{q.marks}]
                          </span>
                        </div>

                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-900">
                          {q.question_text}
                        </p>

                        {q.options.length > 0 && (
                          <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                            {q.options.map((opt, idx) => (
                              <div
                                key={idx}
                                className="rounded-xl bg-slate-50 px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/70"
                              >
                                {opt}
                              </div>
                            ))}
                          </div>
                        )}

                        {q.diagram_signed_urls.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-3">
                            {q.diagram_signed_urls.map((url, idx) => (
                              <div
                                key={idx}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2"
                              >
                                <img
                                  src={url}
                                  alt={`Diagram for Q${q.question_number}`}
                                  className="max-h-52 w-auto object-contain"
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <span className="text-[11px] font-semibold text-indigo-700">
                            Why important: {q.why_high_yield}
                          </span>

                          {paperMode === "exam" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <EyeOff className="h-3.5 w-3.5" />
                              Exam Mode (answer hidden)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSolutions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                              }
                              className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-800"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isOpen ? "Hide Board Answer" : "View Step-Wise Board Answer"}
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${
                                  isOpen ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>

                        {isOpen && (
                          <div className="mt-3 space-y-2 rounded-xl bg-emerald-50/60 p-3.5 ring-1 ring-emerald-200/70">
                            {q.board_answer && (
                              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                                <strong className="text-emerald-900">Board Answer: </strong>
                                {q.board_answer}
                              </p>
                            )}
                            {q.marking_scheme_steps.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {q.marking_scheme_steps.map((st, sIdx) => (
                                  <div
                                    key={sIdx}
                                    className="flex items-start justify-between gap-2 rounded-lg bg-white/90 px-3 py-1.5 text-xs"
                                  >
                                    <span className="text-slate-700">
                                      <strong>Step {st.step}:</strong> {st.expected_point}
                                      {st.examiner_tip && (
                                        <span className="block text-[11px] text-amber-700">
                                          Examiner Tip: {st.examiner_tip}
                                        </span>
                                      )}
                                    </span>
                                    <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                                      {st.marks}m
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
