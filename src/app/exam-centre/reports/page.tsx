import Link from "next/link";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExamCentreTabs } from "@/components/ExamCentreTabs";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { TestReportsClient, type GradedAttemptRecord } from "@/components/TestReportsClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function TestReportsPage({
  searchParams
}: {
  searchParams?: { subject?: string; attempt?: string };
}) {
  const activeSlug = searchParams?.subject || "all";
  const selectedAttemptId = searchParams?.attempt || null;

  const [profile, subjects] = await Promise.all([
    getCurrentProfile(),
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`)
  ]);

  const activeSubject =
    activeSlug !== "all" ? subjects.find((s) => s.slug === activeSlug) ?? null : null;

  const attempts = profile
    ? await query<GradedAttemptRecord>(
        activeSubject
          ? `select ta.id, ta.subject_id, s.name as subject_name, ta.paper_title,
                    ta.difficulty, ta.content_origin, ta.total_marks, ta.duration_mins,
                    ta.time_taken_secs, ta.status, ta.paper_snapshot_json,
                    ta.answers_json, ta.grading_json, ta.score_obtained, ta.percentage,
                    ta.started_at, ta.submitted_at
             from public.test_attempts ta
             join public.subjects s on s.id = ta.subject_id
             where ta.user_id = $1 and ta.subject_id = $2
             order by ta.started_at desc
             limit 25`
          : `select ta.id, ta.subject_id, s.name as subject_name, ta.paper_title,
                    ta.difficulty, ta.content_origin, ta.total_marks, ta.duration_mins,
                    ta.time_taken_secs, ta.status, ta.paper_snapshot_json,
                    ta.answers_json, ta.grading_json, ta.score_obtained, ta.percentage,
                    ta.started_at, ta.submitted_at
             from public.test_attempts ta
             join public.subjects s on s.id = ta.subject_id
             where ta.user_id = $1
             order by ta.started_at desc
             limit 25`,
        activeSubject ? [profile.id, activeSubject.id] : [profile.id]
      ).catch(() => [])
    : [];

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              {activeSubject ? activeSubject.name : "All ICSE Class 10 Subjects"} • Phase 4
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Test Reports &amp; Mark Disputes
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Review step-wise AI practice grading, inspect chapter-wise accuracy, and submit a{" "}
              <strong>Mark Dispute</strong> for second-pass Chief Examiner re-evaluation on any
              question.
            </p>
          </div>

          <ExamCentreTabs
            activeTab="reports"
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        </div>

        <SubjectSwitcher
          basePath="/exam-centre/reports"
          subjects={subjects}
          activeSlug={activeSubject ? activeSubject.slug : "all"}
          allowAll
        />

        {attempts.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <ClipboardCheck className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">No timed tests completed yet</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              Generate a Model Paper (Easy, Medium, or Hard) and click{" "}
              <strong>Start Timed Test</strong> to receive a graded report card here.
            </p>
            <Link href="/exam-centre/model-papers" className="btn-primary mt-5 inline-flex text-xs">
              Open Model Papers
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <TestReportsClient
            initialAttempts={attempts}
            initialSelectedId={selectedAttemptId || attempts[0]?.id || null}
          />
        )}
      </div>
    </AppShell>
  );
}
