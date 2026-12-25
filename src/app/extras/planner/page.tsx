import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { StudyPlannerClient } from "@/components/StudyPlannerClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function StudyPlannerPage({
  searchParams
}: {
  searchParams: { subject?: string };
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [subjects, savedPlans] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<any>(
      `select * from public.study_plans where user_id = $1 order by updated_at desc limit 10`,
      [profile.id]
    ).catch(() => [])
  ]);

  const matchedSubject = searchParams?.subject
    ? subjects.find((s) => s.slug === searchParams.subject)
    : undefined;

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Personalized Board Countdown
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              ICSE Class 10 Study Planner
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Build a focused 7, 14, or 21-day sprint for any particular ICSE subject—or combine
              subjects—grounded in your weak AI Tutor topics, high-weightage chapters, and due
              Mistake Notebook items.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <StudyPlannerClient
          subjects={subjects}
          initialPlans={savedPlans}
          defaultSubjectId={matchedSubject?.id}
        />
      </div>
    </AppShell>
  );
}
