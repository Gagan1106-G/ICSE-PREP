import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { SubjectRoadmapClient } from "@/components/SubjectRoadmapClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function SubjectRoadmapPage({
  searchParams
}: {
  searchParams: { subject?: string };
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const subjects = await query<Subject>(
    `select * from public.subjects where is_active = true order by name asc`
  );

  const matchedSubject = searchParams?.subject
    ? subjects.find((s) => s.slug === searchParams.subject)
    : undefined;

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Visual Subject Mastery Path
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              ICSE Subject Mastery Roadmap
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Select any ICSE Class 10 subject to see your step-by-step milestone roadmap from
              high-weightage chapters to full syllabus completion, mistake clearing, and 95%+
              timed mocks.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <SubjectRoadmapClient subjects={subjects} defaultSubjectId={matchedSubject?.id} />
      </div>
    </AppShell>
  );
}
