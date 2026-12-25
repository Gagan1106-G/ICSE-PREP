"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Map,
  Sparkles
} from "lucide-react";
import type { Subject } from "@/types/database";

export function StudyPlannerClient({
  subjects,
  initialPlans,
  defaultSubjectId
}: {
  subjects: Subject[];
  initialPlans: any[];
  defaultSubjectId?: string;
}) {
  const [plans, setPlans] = useState<any[]>(initialPlans);
  const [plan, setPlan] = useState<any | null>(initialPlans[0] || null);

  // Default to Single-Subject mode so students build a focused plan for one chosen subject
  const [mode, setMode] = useState<"single" | "multi">("single");
  const [singleSubjectId, setSingleSubjectId] = useState<string>(
    defaultSubjectId || subjects[0]?.id || ""
  );
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>(
    defaultSubjectId ? [defaultSubjectId] : []
  );
  const [planDays, setPlanDays] = useState<7 | 14 | 21>(14);
  const [examDate, setExamDate] = useState<string>(
    initialPlans[0]?.exam_date ? String(initialPlans[0].exam_date).slice(0, 10) : "2027-02-20"
  );
  const [dailyHours, setDailyHours] = useState<number>(
    Number(initialPlans[0]?.daily_hours) || 2.5
  );
  const [generating, setGenerating] = useState(false);
  const [togglingTask, setTogglingTask] = useState<string | null>(null);

  const days: any[] = Array.isArray(plan?.plan_days_json) ? plan.plan_days_json : [];
  const completedSet = new Set<string>(
    Array.isArray(plan?.completed_task_ids) ? plan.completed_task_ids : []
  );

  const totalTasks = days.reduce((sum, d) => sum + (d.tasks?.length || 0), 0);
  const completedCount = completedSet.size;
  const pct = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const activeSingleSubject = subjects.find((s) => s.id === singleSubjectId);

  function toggleSubject(id: string) {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleGenerate() {
    const focusIds =
      mode === "single"
        ? singleSubjectId
          ? [singleSubjectId]
          : []
        : selectedSubjectIds;

    setGenerating(true);
    try {
      const res = await fetch("/api/extras/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_date: examDate,
          daily_hours: dailyHours,
          plan_days: planDays,
          focus_subject_ids: focusIds
        })
      });
      const data = await res.json();
      if (res.ok && data.plan) {
        setPlan(data.plan);
        setPlans((prev) => [data.plan, ...prev.filter((p) => p.id !== data.plan.id)]);
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleTask(taskId: string) {
    if (!plan?.id) return;
    setTogglingTask(taskId);
    try {
      const res = await fetch("/api/extras/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: plan.id, task_id: taskId })
      });
      const data = await res.json();
      if (res.ok && data.plan) {
        setPlan(data.plan);
        setPlans((prev) => prev.map((p) => (p.id === data.plan.id ? data.plan : p)));
      }
    } finally {
      setTogglingTask(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Builder Card */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Build a Subject-Focused ICSE Study Plan
            </h2>
            <p className="text-xs text-slate-600">
              Generate a dedicated schedule for one particular subject (or combine multiple
              subjects) grounded strictly in that subject&apos;s weak topics, past-paper weightage,
              and logged mistakes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === "single" && activeSingleSubject && (
              <Link
                href={`/extras/roadmap?subject=${encodeURIComponent(activeSingleSubject.slug)}`}
                className="btn-secondary text-xs"
              >
                <Map className="h-3.5 w-3.5" /> View {activeSingleSubject.name} Roadmap
              </Link>
            )}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="btn-primary text-xs"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building Schedule...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />{" "}
                  {mode === "single" && activeSingleSubject
                    ? `Generate ${activeSingleSubject.name} Plan (${planDays}d)`
                    : `Generate ${planDays}-Day Plan`}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mode Switch: Single Subject vs Multi/All */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("single")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              mode === "single"
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Particular Subject (Recommended)
          </button>
          <button
            type="button"
            onClick={() => setMode("multi")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              mode === "multi"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Multi-Subject / All Subjects
          </button>
        </div>

        {/* Subject Selector */}
        {mode === "single" ? (
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Choose the Subject for Your Study Plan
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subjects.map((s) => {
                const active = singleSubjectId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSingleSubjectId(s.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pick Multiple Subjects (leave empty to include all {subjects.length} subjects)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subjects.map((s) => {
                const active = selectedSubjectIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSubject(s.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Plan Duration
            </label>
            <div className="mt-1.5 flex gap-1.5">
              {([7, 14, 21] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPlanDays(d)}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                    planDays === d
                      ? "bg-slate-900 text-white"
                      : "bg-white/85 text-slate-600 ring-1 ring-slate-200 hover:bg-white"
                  }`}
                >
                  {d} Days
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Target Exam Date
            </label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="glass-input mt-1 text-xs font-semibold"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Daily Study Hours ({dailyHours} hrs/day)
            </label>
            <input
              type="range"
              min={1}
              max={8}
              step={0.5}
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
              className="mt-3 w-full accent-brand-600"
            />
          </div>
        </div>
      </section>

      {/* Saved Subject Plans Switcher */}
      {plans.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Saved Plans:
          </span>
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlan(p)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                plan?.id === p.id
                  ? "bg-slate-900 text-white"
                  : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>
      )}

      {/* Active Plan */}
      {plan && days.length > 0 && (
        <section className="space-y-4">
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-5 w-5 text-brand-600" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{plan.title}</h3>
                <p className="text-xs text-slate-500">
                  {completedCount} of {totalTasks} study blocks completed ({pct}%)
                </p>
              </div>
            </div>
            <div className="h-2.5 w-44 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-600 to-emerald-500 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {days.map((day) => (
              <div key={day.day_number} className="glass-card rounded-3xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-2">
                  <div>
                    <span className="text-xs font-extrabold text-slate-900">
                      Day {day.day_number} • {day.label}
                    </span>
                    {day.focus_theme && (
                      <p className="text-[10px] font-semibold text-brand-700">{day.focus_theme}</p>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    <Clock className="h-3 w-3" /> {day.total_mins} mins
                  </span>
                </div>

                <div className="space-y-2">
                  {(day.tasks || []).map((task: any) => {
                    const done = completedSet.has(task.id);
                    return (
                      <div
                        key={task.id}
                        className={`flex items-start justify-between gap-2 rounded-2xl p-2.5 text-xs transition ${
                          done
                            ? "bg-emerald-50/70 text-slate-500"
                            : "bg-white/85 ring-1 ring-slate-200/70"
                        }`}
                      >
                        <button
                          type="button"
                          disabled={togglingTask === task.id}
                          onClick={() => handleToggleTask(task.id)}
                          className="flex items-start gap-2 text-left"
                        >
                          {done ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                          )}
                          <div>
                            <p
                              className={`font-semibold ${
                                done ? "line-through" : "text-slate-900"
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {task.subject_name} • {task.duration_mins} mins
                            </p>
                          </div>
                        </button>
                        <Link
                          href={task.href || "/exam-centre"}
                          className="shrink-0 rounded-lg p-1 text-brand-600 hover:bg-brand-50"
                          title="Open study module"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
