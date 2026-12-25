"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { ImportantPaperBuilder } from "@/components/ImportantPaperBuilder";
import type { ImportantQuestionItem, SubjectPatternAnalytics } from "@/lib/analytics";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";
import type { MarkingSchemeStep, Subject } from "@/types/database";

interface GeneratedPracticeQuestion {
  chapter_name: string;
  topic_name: string;
  marks: number;
  question_type: string;
  is_competency_based: boolean;
  why_high_yield: string;
  question_text: string;
  board_answer: string;
  marking_scheme_steps: MarkingSchemeStep[];
}

export function ImportantQuestionsClient({
  analytics,
  subjects,
  subjectId,
  subjectName,
  subjectSlug
}: {
  analytics: SubjectPatternAnalytics;
  subjects: Subject[];
  subjectId: string | null;
  subjectName: string;
  subjectSlug: string;
}) {
  // Always default to Exam Mode (answers hidden until Practice Mode is selected)
  const [studyMode, setStudyMode] = useState<"exam" | "practice">("exam");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [marksFilter, setMarksFilter] = useState<string>("all");
  const [chapterFilter, setChapterFilter] = useState<string>("all");
  const [competencyOnly, setCompetencyOnly] = useState(false);
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(15);

  // Optional 3-question quick AI practice drawer
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiQuestions, setAiQuestions] = useState<GeneratedPracticeQuestion[]>([]);
  const [openAiSolutions, setOpenAiSolutions] = useState<Record<number, boolean>>({});

  const qs = subjectSlug && subjectSlug !== "all" ? `?subject=${encodeURIComponent(subjectSlug)}` : "";

  const filteredQuestions = useMemo(() => {
    return analytics.important_questions.filter((q) => {
      if (tierFilter !== "all" && q.priority_tier !== tierFilter) return false;
      if (marksFilter === "3plus" && q.marks < 3) return false;
      if (marksFilter === "1-2" && q.marks >= 3) return false;
      if (chapterFilter !== "all" && q.chapter_id !== chapterFilter) return false;
      if (competencyOnly && !q.is_competency_based) return false;
      return true;
    });
  }, [analytics.important_questions, tierFilter, marksFilter, chapterFilter, competencyOnly]);

  const displayedQuestions = filteredQuestions.slice(0, visibleCount);

  async function handleGenerateAiPractice() {
    setAiLoading(true);
    setAiError(null);
    setAiDrawerOpen(true);
    try {
      const res = await fetch("/api/exam-centre/important-practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject_id: subjectId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate AI practice questions");
      setAiQuestions(data.questions || []);
      setOpenAiSolutions({});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  function toggleSolution(id: string) {
    if (studyMode !== "practice") return;
    setOpenSolutions((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-5">
      {/* Full Board-Pattern Important Question Paper Builder */}
      <ImportantPaperBuilder
        subjects={subjects}
        activeSubjectId={subjectId}
        totalPapersForView={analytics.total_papers}
      />

      {/* Top Must-Master Topics Strip */}
      {analytics.topics.length > 0 && (
        <section className="glass-card no-print rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              <Flame className="h-4 w-4 text-rose-500" />
              Top Must-Master Topics ({subjectName})
            </h2>
            <Link
              href={`/exam-centre/analysis${qs}`}
              className="text-xs font-bold text-brand-600 hover:underline"
            >
              Full Pattern Breakdown →
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {analytics.topics.slice(0, 6).map((tp) => (
              <Link
                key={tp.topic_id}
                href={`/tutor${qs ? `${qs}&` : "?"}topic=${encodeURIComponent(tp.topic_id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200/80 transition hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200"
              >
                <BookOpen className="h-3.5 w-3.5 text-brand-600" />
                <span>{tp.topic_name}</span>
                <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                  {tp.total_marks}m
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Mode Switcher + Filter Toolbar */}
      <section className="glass-panel no-print rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Exam Mode vs Practice Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100/90 p-1 ring-1 ring-slate-200/70">
              <button
                type="button"
                onClick={() => {
                  setStudyMode("exam");
                  setOpenSolutions({});
                  setOpenAiSolutions({});
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  studyMode === "exam"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Exam Mode (Answers Hidden)
              </button>
              <button
                type="button"
                onClick={() => setStudyMode("practice")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  studyMode === "practice"
                    ? "bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Practice Mode (Show Answers)
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 font-semibold text-slate-700 outline-none focus:border-brand-500"
            >
              <option value="all">All Priorities</option>
              <option value="Must-Master">Must-Master</option>
              <option value="High Yield">High Yield</option>
              <option value="Good to Revise">Good to Revise</option>
            </select>

            <select
              value={marksFilter}
              onChange={(e) => setMarksFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 font-semibold text-slate-700 outline-none focus:border-brand-500"
            >
              <option value="all">All Marks</option>
              <option value="3plus">3+ Marks (Board Core)</option>
              <option value="1-2">1–2 Marks (Short/MCQ)</option>
            </select>

            {analytics.chapters.length > 0 && (
              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="max-w-[200px] truncate rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 font-semibold text-slate-700 outline-none focus:border-brand-500"
              >
                <option value="all">All Chapters</option>
                {analytics.chapters.map((c) => (
                  <option key={c.chapter_id} value={c.chapter_id}>
                    Ch {c.chapter_number}. {c.chapter_name}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={competencyOnly}
                onChange={(e) => setCompetencyOnly(e.target.checked)}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Competency Only
            </label>
          </div>
        </div>
      </section>

      {/* Quick 3-Question AI Practice Drawer */}
      <section className="glass-card no-print overflow-hidden rounded-3xl border-indigo-200/80">
        <div className="flex flex-col gap-3 bg-gradient-to-r from-indigo-50/80 via-white/80 to-purple-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Quick 3-Question High-Yield Drill (AI Practice)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Need a fast 10-minute warm-up? Generate 3 fresh 3–4 mark questions targeting your
              top recurring topics. Labeled <strong>AI practice — pattern-based</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateAiPractice}
              disabled={aiLoading}
              className="btn-secondary text-xs"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  {aiQuestions.length > 0 ? "Regenerate 3 AI Questions" : "Generate 3 AI Questions"}
                </>
              )}
            </button>
            {aiQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => setAiDrawerOpen((v) => !v)}
                className="btn-secondary py-2 text-xs"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${aiDrawerOpen ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </div>
        </div>

        <div className="disclosure-content" data-open={aiDrawerOpen}>
          <div className="disclosure-inner">
            <div className="space-y-3 border-t border-indigo-100 p-4 sm:p-5">
              {aiError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {aiError}
                </div>
              )}

              {aiQuestions.map((aq, idx) => {
                const isOpen = studyMode === "practice" && Boolean(openAiSolutions[idx]);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white/90 p-4 ring-1 ring-indigo-200/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          AI practice — pattern-based
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          {aq.marks} marks
                        </span>
                        {aq.is_competency_based && (
                          <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                            Competency-Based
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {aq.chapter_name} → {aq.topic_name}
                      </span>
                    </div>

                    <p className="mt-2.5 whitespace-pre-line text-sm font-semibold text-slate-900">
                      {aq.question_text}
                    </p>
                    <p className="mt-1.5 text-[11px] text-indigo-700">
                      <strong>Why high-yield:</strong> {aq.why_high_yield}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      {studyMode === "exam" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                          <EyeOff className="h-3.5 w-3.5" />
                          Switch to Practice Mode above to inspect the board-style solution
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenAiSolutions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800"
                        >
                          {isOpen ? "Hide Solution" : "View Step-Wise Board Solution"}
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    {isOpen && (
                      <div className="mt-3 space-y-2.5 rounded-2xl bg-indigo-50/50 p-3.5 ring-1 ring-indigo-100">
                        <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                          <strong className="text-indigo-900">Model Answer: </strong>
                          {aq.board_answer}
                        </p>
                        {aq.marking_scheme_steps?.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                              Marks Breakdown
                            </p>
                            {aq.marking_scheme_steps.map((st, sIdx) => (
                              <div
                                key={sIdx}
                                className="flex items-start justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 text-xs"
                              >
                                <span className="text-slate-700">
                                  <strong>Step {st.step}:</strong> {st.expected_point}
                                  {st.examiner_tip && (
                                    <span className="block text-[11px] text-amber-700">
                                      Tip: {st.examiner_tip}
                                    </span>
                                  )}
                                </span>
                                <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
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
        </div>
      </section>

      {/* Ranked Official Important Questions List */}
      <section className="no-print space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-bold text-slate-600">
            Showing {displayedQuestions.length} of {filteredQuestions.length} ranked official
            questions
          </p>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Official CISCE Questions
          </span>
        </div>

        {displayedQuestions.map((q, index) => (
          <ImportantQuestionCard
            key={q.id}
            rank={index + 1}
            q={q}
            studyMode={studyMode}
            isOpen={studyMode === "practice" && Boolean(openSolutions[q.id])}
            onToggle={() => toggleSolution(q.id)}
            subjectSlug={subjectSlug}
          />
        ))}

        {filteredQuestions.length > visibleCount && (
          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 15)}
              className="btn-secondary text-xs"
            >
              Load More Important Questions ({filteredQuestions.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function ImportantQuestionCard({
  rank,
  q,
  studyMode,
  isOpen,
  onToggle,
  subjectSlug
}: {
  rank: number;
  q: ImportantQuestionItem;
  studyMode: "exam" | "practice";
  isOpen: boolean;
  onToggle: () => void;
  subjectSlug: string;
}) {
  const tierColor =
    q.priority_tier === "Must-Master"
      ? "bg-rose-50 text-rose-700 ring-rose-200/80"
      : q.priority_tier === "High Yield"
        ? "bg-amber-50 text-amber-700 ring-amber-200/80"
        : "bg-slate-100 text-slate-600 ring-slate-200/80";

  return (
    <article className="glass-card rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-6 min-w-[1.75rem] items-center justify-center rounded-lg bg-slate-900 px-1.5 text-[11px] font-extrabold text-white">
            #{rank}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${tierColor}`}>
            {q.priority_tier}
          </span>
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
            {q.marks} {q.marks === 1 ? "mark" : "marks"}
          </span>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
            {q.exam_year} • Q{q.question_number}
          </span>
          {subjectSlug === "all" && (
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">
              {q.subject_name}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {q.reason_badges.map((badge) => (
            <span
              key={badge}
              className="rounded-lg bg-indigo-50/90 px-2 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200/60"
            >
              {badge}
            </span>
          ))}
        </div>
      </div>

      {/* Chapter / Topic metadata */}
      {(q.chapter_name || q.topic_name) && (
        <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
          {q.chapter_name || "Unmapped Chapter"}
          {q.topic_name ? ` → ${q.topic_name}` : ""} •{" "}
          {QUESTION_TYPE_LABELS[q.question_type] || q.question_type}
        </p>
      )}

      {/* Question Text */}
      <p className="mt-2 whitespace-pre-line text-sm font-medium leading-relaxed text-slate-900">
        {q.question_text}
      </p>

      {/* MCQ Options */}
      {q.options.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {q.options.map((opt, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-700 ring-1 ring-slate-200/70"
            >
              {opt}
            </div>
          ))}
        </div>
      )}

      {/* Cropped Official Diagrams */}
      {q.diagram_signed_urls.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {q.diagram_signed_urls.map((url, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
            >
              <img
                src={url}
                alt={`Official diagram for Q${q.question_number}`}
                className="max-h-56 w-auto rounded-lg object-contain"
              />
            </div>
          ))}
        </div>
      )}

      {/* Footer Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3">
        {studyMode === "exam" ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <EyeOff className="h-3.5 w-3.5" />
            Exam Mode active — switch to Practice Mode to view the board answer
          </span>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:text-brand-800"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isOpen ? "Hide Board-Standard Answer" : "Show Board-Standard Answer"}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </button>
        )}

        <div className="flex items-center gap-3 text-xs">
          <Link
            href={`/exam-centre/papers/${q.document_id}`}
            className="font-semibold text-slate-500 hover:text-slate-900"
          >
            Open Full Paper
          </Link>
          {q.topic_id && (
            <Link
              href={`/tutor?topic=${encodeURIComponent(q.topic_id)}`}
              className="font-bold text-indigo-600 hover:underline"
            >
              Learn Topic in Tutor →
            </Link>
          )}
        </div>
      </div>

      {/* Practice Mode Answer Panel */}
      {isOpen && (
        <div className="mt-3 space-y-3 rounded-2xl bg-emerald-50/60 p-4 ring-1 ring-emerald-200/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Board-Standard Solution ({q.marks} {q.marks === 1 ? "mark" : "marks"})
            </span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
              {q.solution_origin === "official_cisce"
                ? "Official CISCE Scheme"
                : q.solution_origin === "ai_practice_verified"
                  ? "AI practice — verified"
                  : "AI practice — unverified"}
            </span>
          </div>

          {q.correct_answer && (
            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
              {q.correct_answer}
            </p>
          )}

          {q.marking_scheme_steps.length > 0 && (
            <div className="space-y-1.5">
              {q.marking_scheme_steps.map((st, sIdx) => (
                <div
                  key={sIdx}
                  className="flex items-start justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 text-xs"
                >
                  <span className="text-slate-700">
                    <strong>Step {st.step}:</strong> {st.expected_point}
                    {st.examiner_tip && (
                      <span className="block text-[11px] text-amber-700">
                        Examiner Tip: {st.examiner_tip}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                    {st.marks}m
                  </span>
                </div>
              ))}
            </div>
          )}

          {q.examiner_comments && (
            <p className="rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200/70">
              <strong>CISCE Examiner Comment:</strong> {q.examiner_comments}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
