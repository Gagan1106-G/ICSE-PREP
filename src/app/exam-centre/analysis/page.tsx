import Link from "next/link";
import { ArrowRight, BarChart3 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExamCentreTabs } from "@/components/ExamCentreTabs";
import { PatternAnalysisClient } from "@/components/PatternAnalysisClient";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { computePatternAnalytics } from "@/lib/analytics";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function PatternAnalysisPage({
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
        <div className="glass-panel flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              {activeSubject ? activeSubject.name : "All ICSE Class 10 Subjects"} • Code-Computed
              Analytics
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Board Exam Pattern Analysis
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              100% mathematically computed from your uploaded &amp; published official CISCE papers
              — zero invented trends or guessed numbers.
            </p>
          </div>

          <ExamCentreTabs
            activeTab="analysis"
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        </div>

        <SubjectSwitcher
          basePath="/exam-centre/analysis"
          subjects={subjects}
          activeSlug={activeSubject ? activeSubject.slug : "all"}
          allowAll
        />

        {analytics.total_questions === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <BarChart3 className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No published {activeSubject ? activeSubject.name : "ICSE"} papers to analyze yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
              Upload and publish official CISCE past papers or the 2027 Specimen Paper for{" "}
              {activeSubject ? activeSubject.name : "any subject"} in Admin → Content Library to
              unlock real chapter weightage, year-by-year marks heatmaps, and competency shifts.
            </p>
            {profile?.role === "admin" && (
              <Link href="/admin/library" className="btn-dark mt-5 inline-flex">
                Upload Official PDFs
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        ) : (
          <PatternAnalysisClient
            analytics={analytics}
            subjectName={activeSubject ? activeSubject.name : "All Subjects"}
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        )}
      </div>
    </AppShell>
  );
}
