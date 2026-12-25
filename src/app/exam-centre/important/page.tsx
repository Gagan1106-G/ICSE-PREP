import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExamCentreTabs } from "@/components/ExamCentreTabs";
import { ImportantQuestionsClient } from "@/components/ImportantQuestionsClient";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { computePatternAnalytics } from "@/lib/analytics";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function ImportantQuestionsPage({
  searchParams
}: {
  searchParams?: { subject?: string };
}) {
  const activeSlug = searchParams?.subject || "all";

  const [profile, subjects] = await Promise.all([
    getCurrentProfile(),
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`)
  ]);

  const activeSubject =
    activeSlug !== "all" ? subjects.find((s) => s.slug === activeSlug) ?? null : null;

  const analytics = await computePatternAnalytics(activeSubject ? activeSubject.id : null);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel no-print flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              {activeSubject ? activeSubject.name : "All ICSE Class 10 Subjects"} • High-Yield Bank
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Important Board Questions &amp; Pattern Paper
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Ranked deterministically from your uploaded CISCE papers — plus 1-click Full
              Board-Pattern Important Question Papers (1m, 2m, 3m, 4m+ matched to each subject).
            </p>
          </div>

          <ExamCentreTabs
            activeTab="important"
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        </div>

        <div className="no-print">
          <SubjectSwitcher
            basePath="/exam-centre/important"
            subjects={subjects}
            activeSlug={activeSubject ? activeSubject.slug : "all"}
            allowAll
          />
        </div>

        {analytics.important_questions.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
              <Flame className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No published {activeSubject ? activeSubject.name : "ICSE"} questions ranked yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
              Upload and publish official CISCE board papers or the 2027 Specimen Paper for{" "}
              {activeSubject ? activeSubject.name : "any subject"} to automatically rank Must-Master
              questions and generate full board-pattern important papers.
            </p>
            {profile?.role === "admin" && (
              <Link href="/admin/library" className="btn-dark mt-5 inline-flex">
                Upload Official PDFs
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        ) : (
          <ImportantQuestionsClient
            analytics={analytics}
            subjects={subjects}
            subjectId={activeSubject ? activeSubject.id : null}
            subjectName={activeSubject ? activeSubject.name : "All Subjects"}
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        )}
      </div>
    </AppShell>
  );
}
