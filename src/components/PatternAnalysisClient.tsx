"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  Compass,
  Flame,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp
} from "lucide-react";
import type { SubjectPatternAnalytics } from "@/lib/analytics";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";

export function PatternAnalysisClient({
  analytics,
  subjectName,
  subjectSlug
}: {
  analytics: SubjectPatternAnalytics;
  subjectName: string;
  subjectSlug: string;
}) {
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showAllTopics, setShowAllTopics] = useState(false);

  const qs = subjectSlug && subjectSlug !== "all" ? `?subject=${encodeURIComponent(subjectSlug)}` : "";
  const maxChapterMarks = Math.max(1, ...analytics.chapters.map((c) => c.total_marks));
  const visibleTopics = showAllTopics ? analytics.topics : analytics.topics.slice(0, 8);

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Published Papers Analyzed
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{analytics.total_papers}</p>
          <p className="mt-1 text-xs text-slate-600">
            {analytics.board_paper_count} board • {analytics.specimen_paper_count} specimen
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Verified Questions &amp; Marks
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {analytics.total_questions}{" "}
            <span className="text-sm font-semibold text-slate-500">
              ({analytics.total_marks} marks)
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Years: {analytics.years_covered.join(", ") || "—"}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Competency-Based Share
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-indigo-700">
            {analytics.overall_competency_pct}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {analytics.specimen_competency_pct !== null
              ? `Specimen: ${analytics.specimen_competency_pct}% competency`
              : "By marks across uploaded papers"}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Top Chapters Concentration
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700">
            {analytics.upcoming_insights.top_chapters_share_pct}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Covered by top {Math.min(4, analytics.chapters.length)} chapters
          </p>
        </div>
      </section>

      {/* Honest 2027 Pattern-Based Practice Insights Card */}
      <section className="glass-panel relative overflow-hidden rounded-3xl border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white/90 to-sky-50/70 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                <Compass className="h-3.5 w-3.5" />
                2027 Pattern-Based Practice Insights
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Evidence-Based (Not a Board Leak)
              </span>
            </div>

            <h2 className="text-lg font-extrabold text-slate-900">
              How CISCE Patterns Shape Your {subjectName} Focus
            </h2>

            <p className="max-w-3xl text-xs leading-relaxed text-slate-700">
              No tool can know the secret 2027 CISCE board paper in advance. Instead, these insights
              are mathematically derived from your uploaded papers to show where marks, recurrence,
              and competency-style questions concentrate most heavily:
            </p>

            <ul className="grid gap-2 pt-1 text-xs text-slate-700 sm:grid-cols-2">
              <li className="rounded-xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <strong className="text-slate-900">High-Weightage Core:</strong>{" "}
                {analytics.upcoming_insights.top_chapter_names.length > 0
                  ? `${analytics.upcoming_insights.top_chapter_names.join(", ")} account for ${analytics.upcoming_insights.top_chapters_share_pct}% of all marks.`
                  : "Tag chapters on uploaded papers to see weightage concentration."}
              </li>
              <li className="rounded-xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <strong className="text-slate-900">Competency Shift:</strong>{" "}
                {analytics.upcoming_insights.competency_trend_note}
              </li>
              <li className="rounded-xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <strong className="text-slate-900">Dominant Formats:</strong>{" "}
                {analytics.upcoming_insights.dominant_question_types
                  .map((qt) => QUESTION_TYPE_LABELS[qt as keyof typeof QUESTION_TYPE_LABELS] || qt)
                  .join(" • ") || "—"}
              </li>
              <li className="rounded-xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                <strong className="text-slate-900">Most Recurring Topics:</strong>{" "}
                {analytics.upcoming_insights.high_recurrence_topics.join(", ") ||
                  "Map topics during review to surface recurring sub-topics."}
              </li>
            </ul>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
            <Link href={`/exam-centre/important${qs}`} className="btn-primary text-xs">
              <Flame className="h-4 w-4" />
              Practice Important Questions
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href={`/tutor${qs}`} className="btn-secondary justify-center text-xs">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Revise Weak Topics in Tutor
            </Link>
          </div>
        </div>
      </section>

      {/* Chapter Weightage Breakdown */}
      <section className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <BarChart3 className="h-4 w-4 text-brand-600" />
              Chapter-Wise Marks Weightage
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sorted by total official marks observed across your published papers.
            </p>
          </div>

          {analytics.years_covered.length > 0 && analytics.chapters.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              className="btn-secondary py-1.5 text-xs"
            >
              <Layers className="h-3.5 w-3.5 text-brand-600" />
              {showHeatmap ? "Hide Year-by-Year Heatmap" : "View Year-by-Year Heatmap"}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showHeatmap ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>

        {analytics.chapters.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-white/70 p-4 text-xs text-slate-500">
            Questions in your library do not have chapter tags assigned yet. Upload the subject
            syllabus PDF and re-extract or assign chapters in Admin → Review.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {analytics.chapters.map((ch) => {
              const barWidth = Math.max(6, Math.round((ch.total_marks / maxChapterMarks) * 100));
              const tierStyle =
                ch.priority_tier === "High Priority"
                  ? "bg-rose-50 text-rose-700 ring-rose-200/80"
                  : ch.priority_tier === "Medium Priority"
                    ? "bg-amber-50 text-amber-700 ring-amber-200/80"
                    : "bg-slate-100 text-slate-600 ring-slate-200/80";

              return (
                <div
                  key={ch.chapter_id}
                  className="rounded-2xl bg-white/75 p-3.5 ring-1 ring-slate-200/70 transition hover:bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        Ch {ch.chapter_number}. {ch.chapter_name}
                      </span>
                      {subjectSlug === "all" && (
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {ch.subject_name}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${tierStyle}`}
                      >
                        {ch.priority_tier}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-bold text-slate-900">
                        {ch.total_marks} marks{" "}
                        <span className="font-semibold text-brand-700">({ch.weightage_pct}%)</span>
                      </span>
                      <span className="text-slate-500">
                        ~{ch.avg_marks_per_paper}/paper • {ch.question_count} Qs •{" "}
                        {ch.competency_pct}% comp.
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500 transition-all duration-500"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Progressive Disclosure: Year-by-Year Marks Heatmap */}
        <div className="disclosure-content" data-open={showHeatmap}>
          <div className="disclosure-inner">
            <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/85">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Chapter</th>
                    {analytics.years_covered.map((yr) => (
                      <th key={yr} className="px-3 py-3 text-center">
                        {yr}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.chapters.map((ch) => (
                    <tr key={ch.chapter_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-semibold text-slate-800">
                        Ch {ch.chapter_number}. {ch.chapter_name}
                      </td>
                      {analytics.years_covered.map((yr) => {
                        const m = ch.marks_by_year[yr] || 0;
                        const heatClass =
                          m >= 10
                            ? "bg-brand-600 text-white font-bold"
                            : m >= 5
                              ? "bg-brand-100 text-brand-800 font-bold"
                              : m > 0
                                ? "bg-sky-50 text-sky-800 font-semibold"
                                : "text-slate-300";
                        return (
                          <td key={yr} className="px-2 py-2 text-center">
                            <span
                              className={`inline-block min-w-[2.25rem] rounded-lg px-2 py-1 ${heatClass}`}
                            >
                              {m > 0 ? m : "—"}
                            </span>
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right font-extrabold text-slate-900">
                        {ch.total_marks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Question Type Mix & Year-over-Year Competency Shift */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Question Types */}
        <div className="glass-card rounded-3xl p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-slate-900">Question Type Mix</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Share of total marks by CISCE question style.
          </p>
          <div className="mt-4 space-y-3">
            {analytics.question_types.map((qt) => (
              <div key={qt.question_type} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {QUESTION_TYPE_LABELS[qt.question_type] || qt.question_type}
                  </span>
                  <span className="font-bold text-slate-900">
                    {qt.marks_pct}%{" "}
                    <span className="font-normal text-slate-500">
                      ({qt.total_marks}m • {qt.count} Qs)
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500"
                    style={{ width: `${Math.max(4, qt.marks_pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Year-over-Year Competency Shift */}
        <div className="glass-card rounded-3xl p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            Year-over-Year Competency Shift
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Percentage of marks tagged as competency / application-based per year.
          </p>
          <div className="mt-4 space-y-3">
            {analytics.year_trends.map((yt) => (
              <div
                key={yt.exam_year}
                className="rounded-2xl bg-white/75 p-3 ring-1 ring-slate-200/70"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900">{yt.exam_year}</span>
                    {yt.has_specimen && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200/70">
                        Includes Specimen
                      </span>
                    )}
                  </div>
                  <span className="font-bold text-indigo-700">
                    {yt.competency_pct}% competency{" "}
                    <span className="font-normal text-slate-500">
                      ({yt.numerical_count} num • {yt.diagram_count} diag)
                    </span>
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                    style={{ width: `${Math.max(4, yt.competency_pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Top Recurring Topics Ranked */}
      {analytics.topics.length > 0 && (
        <section className="glass-card rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <BookOpen className="h-4 w-4 text-brand-600" />
                Most Recurring &amp; High-Yield Topics
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ranked by recurrence across years, total marks, and competency emphasis.
              </p>
            </div>
            {analytics.topics.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllTopics((v) => !v)}
                className="btn-secondary py-1.5 text-xs"
              >
                {showAllTopics
                  ? "Show Top 8"
                  : `Show All ${analytics.topics.length} Topics`}
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleTopics.map((tp) => (
              <div
                key={tp.topic_id}
                className="flex flex-col justify-between rounded-2xl bg-white/80 p-3.5 ring-1 ring-slate-200/70"
              >
                <div>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      tp.priority_tier === "Must-Master"
                        ? "bg-rose-50 text-rose-700"
                        : tp.priority_tier === "High Yield"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tp.priority_tier}
                  </span>
                  <h3 className="mt-2 text-xs font-extrabold text-slate-900">{tp.topic_name}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">{tp.chapter_name}</p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="font-semibold text-slate-700">
                    {tp.total_marks}m • {tp.years_appeared.length} yr
                    {tp.years_appeared.length === 1 ? "" : "s"}
                  </span>
                  <Link
                    href={`/tutor${qs ? `${qs}&` : "?"}topic=${encodeURIComponent(tp.topic_id)}`}
                    className="font-bold text-brand-600 hover:underline"
                  >
                    Learn →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
