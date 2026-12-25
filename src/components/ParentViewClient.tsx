"use client";

import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Compass,
  Mic,
  Printer,
  TrendingUp
} from "lucide-react";

export interface SubjectProgressRow {
  subject_name: string;
  cisce_code: string | null;
  papers_uploaded: number;
  topics_practiced: number;
  avg_mastery: number;
  tests_taken: number;
  avg_test_pct: number | null;
  active_mistakes: number;
}

export function ParentViewClient({
  studentName,
  targetYear,
  overallReadiness,
  totalTests,
  overdueMistakes,
  subjectRows,
  recentAttempts,
  vivaSummary,
  recentViva,
  handwrittenSummary,
  drillSummary
}: {
  studentName: string;
  targetYear: number;
  overallReadiness: number;
  totalTests: number;
  overdueMistakes: number;
  subjectRows: SubjectProgressRow[];
  recentAttempts: {
    id: string;
    paper_title: string;
    subject_name: string;
    difficulty: string;
    score_obtained: number;
    total_marks: number;
    percentage: number;
    submitted_at: string;
  }[];
  vivaSummary: { total: number; understood: number; partial: number; needs_help: number };
  recentViva: {
    id: string;
    comprehension_status: string;
    ai_feedback: string;
    created_at: string;
    topic_name: string;
    subject_name: string;
  }[];
  handwrittenSummary: { count: number; avg_pct: number };
  drillSummary: { count: number; avg_pct: number };
}) {
  const vivaUnderstandingPct =
    vivaSummary.total > 0 ? Math.round((vivaSummary.understood / vivaSummary.total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Print Button */}
      <div className="printable-paper glass-card rounded-3xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              Parent / Teacher Executive Summary • ICSE Class 10 ({targetYear} Target)
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
              {studentName}&apos;s Board Readiness Report
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              100% computed from live PostgreSQL mastery, Timed Tests, Voice Viva focus logs,
              Handwritten OCR grades, and Mistake Notebook records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print btn-primary text-xs"
          >
            <Printer className="h-3.5 w-3.5" /> Print Progress Report
          </button>
        </div>

        {/* Top KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 p-4 ring-1 ring-brand-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-brand-700">Readiness</span>
              <Award className="h-4 w-4 text-brand-600" />
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{overallReadiness}%</p>
            <p className="mt-0.5 text-[10px] text-slate-600">Tutor + Timed Tests</p>
          </div>

          <div className="rounded-2xl bg-emerald-50/70 p-4 ring-1 ring-emerald-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-emerald-700">Timed Tests</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{totalTests}</p>
            <p className="mt-0.5 text-[10px] text-slate-600">Graded board mocks</p>
          </div>

          <div className="rounded-2xl bg-indigo-50/70 p-4 ring-1 ring-indigo-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-indigo-700">Voice Viva</span>
              <Mic className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {vivaSummary.total > 0 ? `${vivaUnderstandingPct}%` : "—"}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-600">
              {vivaSummary.understood}/{vivaSummary.total} verified clear
            </p>
          </div>

          <div className="rounded-2xl bg-violet-50/70 p-4 ring-1 ring-violet-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-violet-700">Handwritten</span>
              <Camera className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {handwrittenSummary.count > 0 ? `${handwrittenSummary.avg_pct}%` : "—"}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-600">
              {handwrittenSummary.count} sheets • {drillSummary.count} diagram drills
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50/70 p-4 ring-1 ring-amber-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-amber-800">Due Mistakes</span>
              {overdueMistakes > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{overdueMistakes}</p>
            <p className="mt-0.5 text-[10px] text-slate-600">1/3/7/21d spaced review</p>
          </div>
        </div>

        {/* Voice Viva Concentration & Understanding Panel */}
        {vivaSummary.total > 0 && (
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                <Mic className="h-3.5 w-3.5 text-indigo-600" /> Live Voice Viva Concentration &amp;
                Comprehension Verification
              </h3>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  Understood Clearly: {vivaSummary.understood}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                  Partial: {vivaSummary.partial}
                </span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                  Needs Help: {vivaSummary.needs_help}
                </span>
              </div>
            </div>

            {recentViva.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {recentViva.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl bg-white/90 p-3 text-xs ring-1 ring-indigo-100"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {v.subject_name}: {v.topic_name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          v.comprehension_status === "understood"
                            ? "bg-emerald-100 text-emerald-800"
                            : v.comprehension_status === "partial"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {v.comprehension_status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{v.ai_feedback}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Subject-by-Subject Matrix */}
        <div>
          <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Subject-by-Subject Breakdown ({subjectRows.length} Active ICSE Subjects)
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-3 py-2.5">Papers</th>
                  <th className="px-3 py-2.5">Tutor Mastery</th>
                  <th className="px-3 py-2.5">Timed Tests</th>
                  <th className="px-3 py-2.5">Avg Score</th>
                  <th className="px-3 py-2.5">Active Mistakes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {subjectRows.map((row) => (
                  <tr key={row.subject_name}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {row.subject_name}{" "}
                      {row.cisce_code && (
                        <span className="text-[10px] font-normal text-slate-400">
                          ({row.cisce_code})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{row.papers_uploaded}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-slate-800">{row.avg_mastery}%</span>
                      <span className="ml-1 text-[10px] text-slate-400">
                        ({row.topics_practiced} topics)
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{row.tests_taken}</td>
                    <td className="px-3 py-2.5 font-bold text-brand-700">
                      {row.avg_test_pct !== null ? `${row.avg_test_pct}%` : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.active_mistakes > 0
                            ? "bg-rose-50 text-rose-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {row.active_mistakes}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Diagram Drills Summary Note */}
        {drillSummary.count > 0 && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-700 ring-1 ring-slate-200/70">
            <Compass className="h-4 w-4 text-brand-600" />
            <span>
              <strong>Diagram &amp; Map Labeling Drills:</strong> {drillSummary.count} drill
              {drillSummary.count === 1 ? "" : "s"} completed with{" "}
              <strong>{drillSummary.avg_pct}%</strong> average accuracy.
            </span>
          </div>
        )}

        {/* Recent Timed Tests */}
        {recentAttempts.length > 0 && (
          <div>
            <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Recent Timed Test Attempts
            </h3>
            <div className="space-y-2">
              {recentAttempts.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50/80 px-4 py-3 text-xs ring-1 ring-slate-200/70"
                >
                  <div>
                    <p className="font-bold text-slate-900">{a.paper_title}</p>
                    <p className="text-[11px] text-slate-500">
                      {a.subject_name} • Difficulty: {a.difficulty} •{" "}
                      {new Date(a.submitted_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                      })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-brand-700">
                      {a.score_obtained} / {a.total_marks} ({a.percentage}%)
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
