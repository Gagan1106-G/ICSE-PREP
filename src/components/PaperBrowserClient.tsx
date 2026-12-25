"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  Clock,
  Eye,
  Filter,
  Lock,
  MessageSquareWarning,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  ZoomIn
} from "lucide-react";
import { ContentOriginBadge, SolutionOriginBadge } from "@/components/ProvenanceBadge";
import { formatMarks, QUESTION_TYPE_LABELS } from "@/lib/utils";
import type { ChapterRecord, QuestionRecord, TopicRecord } from "@/types/database";

interface QuestionWithUrls extends QuestionRecord {
  diagram_signed_urls: string[];
}

type StudyMode = "exam" | "practice";

function formatElapsed(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PaperBrowserClient({
  questions,
  chapters,
  topics
}: {
  questions: QuestionWithUrls[];
  chapters: ChapterRecord[];
  topics: TopicRecord[];
}) {
  // Always default to Exam Mode so answers stay strictly hidden until Practice Mode is chosen
  const [mode, setMode] = useState<StudyMode>("exam");
  const [confirmPracticeOpen, setConfirmPracticeOpen] = useState(false);

  // Built-in optional Exam Mode stopwatch
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [chapterFilter, setChapterFilter] = useState<string>("all");
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [competencyOnly, setCompetencyOnly] = useState<boolean>(false);
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [revealedStepCount, setRevealedStepCount] = useState<Record<string, number>>({});
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning || mode !== "exam") return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, mode]);

  const sections = useMemo(
    () => Array.from(new Set(questions.map((q) => q.section))),
    [questions]
  );

  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c.name])), [chapters]);
  const topicMap = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);

  const availableTopics = useMemo(() => {
    if (chapterFilter === "all") return topics;
    return topics.filter((t) => t.chapter_id === chapterFilter);
  }, [topics, chapterFilter]);

  const activeFilterCount =
    (sectionFilter !== "all" ? 1 : 0) +
    (chapterFilter !== "all" ? 1 : 0) +
    (topicFilter !== "all" ? 1 : 0) +
    (competencyOnly ? 1 : 0);

  const filtered = useMemo(() => {
    return questions.filter((q) => {
      if (sectionFilter !== "all" && q.section !== sectionFilter) return false;
      if (chapterFilter !== "all" && q.chapter_id !== chapterFilter) return false;
      if (topicFilter !== "all" && q.topic_id !== topicFilter) return false;
      if (competencyOnly && !q.is_competency_based) return false;
      return true;
    });
  }, [questions, sectionFilter, chapterFilter, topicFilter, competencyOnly]);

  function handleSelectExamMode() {
    setMode("exam");
    setConfirmPracticeOpen(false);
    setOpenSolutions({});
  }

  function handleRequestPracticeMode() {
    if (mode === "practice") return;
    setConfirmPracticeOpen(true);
  }

  function handleConfirmPracticeMode() {
    setTimerRunning(false);
    setMode("practice");
    setConfirmPracticeOpen(false);
  }

  function toggleSolution(id: string) {
    if (mode !== "practice") return;
    setOpenSolutions((prev) => {
      const nextOpen = !prev[id];
      if (nextOpen && !revealedStepCount[id]) {
        setRevealedStepCount((r) => ({ ...r, [id]: 1 }));
      }
      return { ...prev, [id]: nextOpen };
    });
  }

  function resetFilters() {
    setSectionFilter("all");
    setChapterFilter("all");
    setTopicFilter("all");
    setCompetencyOnly(false);
  }

  return (
    <div className="space-y-4">
      {/* Exam Mode vs Practice Mode Selector */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
                mode === "exam" ? "bg-slate-900" : "bg-brand-600"
              }`}
            >
              {mode === "exam" ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <BookOpenCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  {mode === "exam" ? "Exam Mode Active" : "Practice Mode Active"}
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    mode === "exam"
                      ? "bg-slate-900 text-white"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {mode === "exam" ? "Answers Locked" : "Solutions Unlocked"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {mode === "exam"
                  ? "All answers and marking schemes are hidden so you can solve the paper like a real ICSE board exam."
                  : "Step-wise ICSE board-standard solutions are unlocked for self-checking."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-slate-100/90 p-1 ring-1 ring-slate-200/70">
              <button
                type="button"
                onClick={handleSelectExamMode}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  mode === "exam"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Exam Mode
              </button>
              <button
                type="button"
                onClick={handleRequestPracticeMode}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  mode === "practice"
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                Practice Mode
              </button>
            </div>

            {mode === "exam" && (
              <div className="inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
                <Clock className="h-3.5 w-3.5 text-brand-600" />
                <span className="font-mono font-bold tabular-nums">
                  {formatElapsed(elapsedSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="rounded-lg bg-slate-100 p-1 text-slate-700 hover:bg-slate-200"
                  title={timerRunning ? "Pause timer" : "Start exam timer"}
                >
                  {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                {elapsedSeconds > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setElapsedSeconds(0);
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Reset timer"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Practice Mode Confirmation Banner */}
        {confirmPracticeOpen && mode === "exam" && (
          <div className="mt-3.5 flex flex-col gap-3 rounded-2xl bg-amber-50/90 p-3.5 ring-1 ring-amber-200 sm:flex-row sm:items-center sm:justify-between animate-fade-in-up">
            <p className="text-xs font-medium text-amber-950">
              <strong>Switch to Practice Mode?</strong> This will unlock step-wise ICSE
              board-standard answers and examiner tips for self-checking.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmPracticeMode}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                Yes, Enable Practice Mode
              </button>
              <button
                type="button"
                onClick={() => setConfirmPracticeOpen(false)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Stay in Exam Mode
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Progressive Disclosure Filter Bar */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 transition hover:text-brand-700"
          >
            <Filter className="h-3.5 w-3.5 text-brand-600" />
            Filters (Section, Chapter &amp; Topic)
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-300 ${
                filtersOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
              {filtered.length} / {questions.length} questions
            </span>
          </div>
        </div>

        <div className="disclosure-content" data-open={filtersOpen}>
          <div className="disclosure-inner">
            <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200/60 bg-white/40 px-4 py-3.5">
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-brand-500"
              >
                <option value="all">All Sections</option>
                {sections.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={chapterFilter}
                onChange={(e) => {
                  setChapterFilter(e.target.value);
                  setTopicFilter("all");
                }}
                className="max-w-[240px] rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-brand-500"
              >
                <option value="all">All Chapters</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Ch {c.chapter_number}: {c.name}
                  </option>
                ))}
              </select>

              {availableTopics.length > 0 && (
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  className="max-w-[260px] rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-brand-500"
                >
                  <option value="all">All Topics</option>
                  {availableTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-brand-300">
                <input
                  type="checkbox"
                  checked={competencyOnly}
                  onChange={(e) => setCompetencyOnly(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600"
                />
                Competency-based only
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Question Cards */}
      <div className="space-y-4">
        {filtered.map((q) => {
          const isOpen = mode === "practice" && Boolean(openSolutions[q.id]);
          const steps = q.marking_scheme_steps ?? [];
          const visibleSteps = revealedStepCount[q.id] ?? steps.length;
          const hasSolution = steps.length > 0 || Boolean(q.correct_answer);
          const chapterName = q.chapter_id ? chapterMap.get(q.chapter_id) : null;
          const topicName = q.topic_id ? topicMap.get(q.topic_id) : null;

          return (
            <article key={q.id} className="glass-card-interactive rounded-3xl p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                  Q{q.question_number}
                </span>
                <span className="rounded-xl bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/70">
                  {q.section}
                </span>
                <span className="rounded-xl bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200/70">
                  {formatMarks(q.marks)}
                </span>
                <span className="rounded-xl bg-white/80 px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200/70">
                  {QUESTION_TYPE_LABELS[q.question_type]}
                </span>
                {q.is_competency_based && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                    <Sparkles className="h-3 w-3" />
                    Competency
                  </span>
                )}
                <ContentOriginBadge origin={q.content_origin} />
              </div>

              {(chapterName || topicName) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {chapterName && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200/70">
                      <Tag className="h-3 w-3" />
                      {chapterName}
                    </span>
                  )}
                  {topicName && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/70">
                      Topic: {topicName}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
                {q.question_text}
              </p>

              {q.options && q.options.length > 0 && (
                <ul className="mt-3.5 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, i) => (
                    <li
                      key={i}
                      className="rounded-2xl border border-slate-200/80 bg-white/75 px-3.5 py-2.5 text-xs text-slate-800 transition hover:border-brand-200 hover:bg-white"
                    >
                      {opt}
                    </li>
                  ))}
                </ul>
              )}

              {q.diagram_signed_urls.length > 0 && (
                <div className="mt-3.5 flex flex-wrap gap-3">
                  {q.diagram_signed_urls.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setZoomedImage(url)}
                      className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm transition hover:border-brand-300"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Diagram for Q${q.question_number}`}
                        className="max-h-52 rounded-xl object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                        <ZoomIn className="h-3 w-3" /> Zoom
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Footer Bar: Locked in Exam Mode, Interactive in Practice Mode */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3.5">
                {mode === "exam" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                      <Lock className="h-3 w-3 text-slate-500" />
                      Answer hidden in Exam Mode
                    </span>
                    <button
                      type="button"
                      onClick={handleRequestPracticeMode}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Switch to Practice Mode to check answer
                    </button>
                  </>
                ) : (
                  <>
                    <SolutionOriginBadge origin={q.solution_origin} />

                    <button
                      type="button"
                      onClick={() => toggleSolution(q.id)}
                      className="btn-secondary"
                    >
                      <Eye className="h-3.5 w-3.5 text-brand-600" />
                      {isOpen
                        ? "Hide Board Solution"
                        : `Board-Standard Solution (${formatMarks(q.marks)})`}
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </>
                )}
              </div>

              {/* Smooth Progressive Disclosure of Marking Scheme (Practice Mode Only) */}
              {mode === "practice" && (
                <div className="disclosure-content" data-open={isOpen}>
                  <div className="disclosure-inner">
                    <div className="mt-3.5 space-y-3 rounded-2xl border border-slate-200/80 bg-white/75 p-4 backdrop-blur-md">
                      {!hasSolution ? (
                        <p className="text-xs text-slate-500">
                          No marking scheme attached yet. Solutions appear once the CISCE Analysis
                          of Pupil Performance report is uploaded or an admin verifies a draft.
                        </p>
                      ) : (
                        <>
                          {q.solution_origin === "ai_unverified" && (
                            <div className="rounded-xl bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
                              <strong>AI practice — unverified:</strong> Structured to ICSE board
                              marks ({formatMarks(q.marks)}), not yet verified against an official
                              CISCE Pupil Performance report.
                            </div>
                          )}

                          {steps.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <span>Marks-Wise Step Breakdown</span>
                                <span className="text-emerald-700">
                                  Total: {formatMarks(q.marks)}
                                </span>
                              </div>
                              <ol className="space-y-2">
                                {steps.slice(0, visibleSteps).map((step, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start justify-between gap-3 rounded-xl bg-white p-3 text-xs shadow-sm ring-1 ring-slate-200/70 animate-fade-in-up"
                                  >
                                    <div>
                                      <span className="font-bold text-slate-900">
                                        Step {step.step || idx + 1}:{" "}
                                      </span>
                                      <span className="whitespace-pre-wrap text-slate-700">
                                        {step.expected_point}
                                      </span>
                                      {step.examiner_tip && (
                                        <p className="mt-1 text-[11px] text-slate-500">
                                          Board Tip: {step.examiner_tip}
                                        </p>
                                      )}
                                    </div>
                                    <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                                      +{step.marks}
                                    </span>
                                  </li>
                                ))}
                              </ol>

                              {visibleSteps < steps.length && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedStepCount((r) => ({
                                        ...r,
                                        [q.id]: Math.min(steps.length, (r[q.id] ?? 1) + 1)
                                      }))
                                    }
                                    className="rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
                                  >
                                    Reveal Step {visibleSteps + 1} of {steps.length}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedStepCount((r) => ({ ...r, [q.id]: steps.length }))
                                    }
                                    className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                                  >
                                    Show all steps
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {q.correct_answer && visibleSteps >= steps.length && (
                            <div className="rounded-xl bg-emerald-50/75 px-3.5 py-3 text-xs text-emerald-950 ring-1 ring-emerald-200/70">
                              <strong className="block font-bold">
                                Complete Board-Standard Answer ({formatMarks(q.marks)}):
                              </strong>
                              <p className="mt-1 whitespace-pre-wrap leading-relaxed font-normal">
                                {q.correct_answer}
                              </p>
                            </div>
                          )}

                          {q.examiner_comments && visibleSteps >= steps.length && (
                            <div className="flex items-start gap-2.5 rounded-xl bg-blue-50/80 p-3 text-xs text-blue-950 ring-1 ring-blue-200/80">
                              <MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                              <div>
                                <strong className="block font-bold">CISCE Examiner Comments</strong>
                                <p className="mt-0.5 leading-relaxed text-blue-900">
                                  {q.examiner_comments}
                                </p>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Lightbox Modal for Diagrams */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-auto rounded-3xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              className="absolute right-4 top-4 rounded-xl bg-slate-900/80 p-2 text-white hover:bg-slate-900"
              aria-label="Close zoom"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedImage}
              alt="Enlarged question diagram"
              className="max-h-[84vh] rounded-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
