"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Compass,
  Loader2,
  Map,
  Sparkles,
  Target
} from "lucide-react";
import type { Subject } from "@/types/database";

export function SubjectRoadmapClient({
  subjects,
  defaultSubjectId
}: {
  subjects: Subject[];
  defaultSubjectId?: string;
}) {
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId || subjects[0]?.id || "");
  const [roadmap, setRoadmap] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [strategy, setStrategy] = useState<any | null>(null);
  const [loadingStrategy, setLoadingStrategy] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!subjectId) return;
      setLoading(true);
      setStrategy(null);
      try {
        const res = await fetch(`/api/extras/roadmap?subjectId=${encodeURIComponent(subjectId)}`);
        const data = await res.json();
        if (active && res.ok) {
          setRoadmap(data);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [subjectId]);

  async function handleGenerateStrategy() {
    if (!subjectId) return;
    setLoadingStrategy(true);
    try {
      const res = await fetch("/api/extras/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject_id: subjectId })
      });
      const data = await res.json();
      if (res.ok && data.strategy) {
        setStrategy(data.strategy);
      }
    } finally {
      setLoadingStrategy(false);
    }
  }

  const activeSubject = subjects.find((s) => s.id === subjectId);
  const summary = roadmap?.summary;
  const milestones: any[] = Array.isArray(roadmap?.milestones) ? roadmap.milestones : [];

  return (
    <div className="space-y-6">
      {/* Subject Selector Strip */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Choose Your ICSE Class 10 Subject Roadmap
            </h2>
            <p className="text-xs text-slate-600">
              Step-by-step path from High-Weightage Core Chapters → Full Syllabus → Mistake Fixing
              → 95%+ Board Readiness.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeSubject && (
              <Link
                href={`/extras/planner?subject=${encodeURIComponent(activeSubject.slug)}`}
                className="btn-secondary text-xs"
              >
                <CalendarDays className="h-3.5 w-3.5" /> Build {activeSubject.name} Plan
              </Link>
            )}
            <button
              type="button"
              disabled={loadingStrategy || !subjectId}
              onClick={handleGenerateStrategy}
              className="btn-primary text-xs"
            >
              {loadingStrategy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building Strategy...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> AI 95%+ Subject Strategy
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {subjects.map((s) => {
            const active = s.id === subjectId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSubjectId(s.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-brand-600 text-white shadow-glow"
                    : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white hover:text-slate-900"
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* AI Subject Strategy Card (if generated) */}
      {strategy && (
        <section className="glass-card rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white/95 to-sky-50/60 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-indigo-600" />
              <h3 className="text-sm font-extrabold text-slate-900">
                {activeSubject?.name} — CISCE 95%+ Scoring Strategy
              </h3>
            </div>
            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
              AI practice strategy
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-700">{strategy.exam_pattern_tip}</p>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {(strategy.recommended_phases || []).map((ph: any, idx: number) => (
              <div key={idx} className="rounded-2xl bg-white/90 p-3.5 ring-1 ring-indigo-100">
                <p className="text-xs font-extrabold text-indigo-900">{ph.phase_name}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{ph.goal}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                  {(ph.focus_items || []).map((it: string, i: number) => (
                    <li key={i}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {strategy.top_scoring_secret && (
            <div className="rounded-2xl bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 ring-1 ring-amber-200/80">
              <strong>CISCE Top-Scorer Secret:</strong> {strategy.top_scoring_secret}
            </div>
          )}
        </section>
      )}

      {loading ? (
        <div className="glass-card flex items-center justify-center rounded-3xl p-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" /> Loading subject roadmap...
        </div>
      ) : (
        <>
          {/* Live Subject Readiness KPIs */}
          {summary && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="glass-card rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                  Board Readiness
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {summary.readiness_pct}%
                </p>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-600 to-emerald-500"
                    style={{ width: `${Math.max(4, summary.readiness_pct)}%` }}
                  />
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                  Topics Mastered
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {summary.mastered_topics}/{summary.total_topics}
                </p>
                <p className="text-[11px] text-slate-500">
                  Avg topic mastery: {summary.avg_mastery}% across {summary.total_chapters} chapters
                </p>
              </div>

              <div className="glass-card rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                  Active Mistakes
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {summary.active_mistakes}
                </p>
                <p className="text-[11px] text-slate-500">Logged for spaced review in this subject</p>
              </div>

              <div className="glass-card rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
                  Timed Mocks
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {summary.timed_tests_taken}
                </p>
                <p className="text-[11px] text-slate-500">
                  {summary.timed_tests_taken > 0
                    ? `Avg mock score: ${summary.avg_test_pct}%`
                    : "Take a full mock in Stage 4"}
                </p>
              </div>
            </div>
          )}

          {/* Visual 4-Stage Milestone Path */}
          <div className="relative space-y-5 pl-3 sm:pl-6">
            <div
              className="pointer-events-none absolute bottom-4 left-6 top-4 w-0.5 bg-gradient-to-b from-brand-500 via-indigo-300 to-emerald-400 sm:left-9"
              aria-hidden="true"
            />

            {milestones.map((ms) => {
              const isCompleted = ms.status === "completed";
              const isActive = ms.status === "active";
              return (
                <div key={ms.stage} className="relative pl-8 sm:pl-10">
                  {/* Milestone Node */}
                  <span
                    className={`absolute left-0 top-5 flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white shadow-sm ${
                      isCompleted
                        ? "bg-emerald-600 text-white"
                        : isActive
                          ? "bg-brand-600 text-white"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : isActive ? (
                      <CircleDot className="h-4 w-4" />
                    ) : (
                      <Target className="h-3.5 w-3.5" />
                    )}
                  </span>

                  <div className="glass-card rounded-3xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-700">
                          Milestone {ms.stage} of 4
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900">{ms.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-600">{ms.subtitle}</p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          isCompleted
                            ? "bg-emerald-100 text-emerald-800"
                            : isActive
                              ? "bg-brand-100 text-brand-800"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {isCompleted ? "Completed" : isActive ? "In Progress" : "Up Next"}
                      </span>
                    </div>

                    {/* Chapter Cards for Stages 1 & 2 */}
                    {Array.isArray(ms.chapters) && (
                      <>
                        {ms.chapters.length === 0 ? (
                          <div className="rounded-2xl bg-slate-50/90 p-4 text-xs text-slate-600">
                            No published chapters in this stage yet. Upload past papers or syllabus
                            chapters for <strong>{activeSubject?.name}</strong> to auto-populate
                            chapter weightage and topic links, or click{" "}
                            <strong>AI 95%+ Subject Strategy</strong> above!
                          </div>
                        ) : (
                          <div className="grid gap-3 md:grid-cols-2">
                            {ms.chapters.map((ch: any) => (
                              <div
                                key={ch.id}
                                className="rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200/80 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-extrabold text-slate-900">
                                      {ch.chapter_number ? `Ch ${ch.chapter_number}. ` : ""}
                                      {ch.name}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                      {ch.past_marks > 0 && (
                                        <span className="rounded-md bg-brand-50 px-1.5 py-0.5 font-bold text-brand-700">
                                          {ch.past_marks}m in past papers
                                        </span>
                                      )}
                                      {ch.active_mistakes > 0 && (
                                        <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 font-bold text-rose-700">
                                          <AlertCircle className="h-2.5 w-2.5" /> {ch.active_mistakes}{" "}
                                          mistake{ch.active_mistakes === 1 ? "" : "s"}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <span className="shrink-0 text-xs font-extrabold text-slate-700">
                                    {ch.avg_mastery}%
                                  </span>
                                </div>

                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className={`h-full rounded-full ${
                                      ch.avg_mastery >= 80
                                        ? "bg-emerald-500"
                                        : ch.avg_mastery >= 40
                                          ? "bg-amber-500"
                                          : "bg-brand-500"
                                    }`}
                                    style={{ width: `${Math.max(4, ch.avg_mastery)}%` }}
                                  />
                                </div>

                                {Array.isArray(ch.topics) && ch.topics.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {ch.topics.map((t: any) => (
                                      <Link
                                        key={t.id}
                                        href={`/tutor/${t.id}`}
                                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                                          t.mastery >= 80
                                            ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                            : "bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50 hover:text-brand-700"
                                        }`}
                                      >
                                        <span>{t.name}</span>
                                        <span className="opacity-70">{t.mastery}%</span>
                                      </Link>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center justify-end gap-2 pt-1 text-[11px]">
                                  <Link
                                    href={`/extras/revision?subject=${encodeURIComponent(
                                      activeSubject?.slug || ""
                                    )}`}
                                    className="inline-flex items-center gap-1 font-bold text-brand-600 hover:underline"
                                  >
                                    <BookOpen className="h-3 w-3" /> 1-Page Sheet
                                  </Link>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {/* Action Pills for Stages 3 & 4 */}
                    {Array.isArray(ms.actions) && ms.actions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {ms.actions.map((act: any, idx: number) => (
                          <Link
                            key={idx}
                            href={act.href}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-800 ring-1 ring-slate-200 hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200"
                          >
                            {ms.stage === 4 ? (
                              <Award className="h-3.5 w-3.5 text-violet-600" />
                            ) : (
                              <Map className="h-3.5 w-3.5 text-brand-600" />
                            )}
                            {act.label}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
