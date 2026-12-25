import { AppShell } from "@/components/AppShell";
import { ExamCentreTabs } from "@/components/ExamCentreTabs";
import { ModelPapersClient, type SavedModelPaper } from "@/components/ModelPapersClient";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function ModelPapersPage({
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

  const savedPapers = await query<SavedModelPaper>(
    activeSubject
      ? `select mp.id, mp.subject_id, s.name as subject_name, s.slug as subject_slug,
                mp.title, mp.subtitle, mp.difficulty, mp.paper_mode, mp.content_origin,
                mp.total_marks, mp.duration_mins, mp.total_papers_analyzed,
                mp.reference_blueprint_title, mp.overall_competency_pct,
                mp.sections_json, mp.created_at
         from public.model_papers mp
         join public.subjects s on s.id = mp.subject_id
         where mp.subject_id = $1
         order by mp.created_at desc
         limit 30`
      : `select mp.id, mp.subject_id, s.name as subject_name, s.slug as subject_slug,
                mp.title, mp.subtitle, mp.difficulty, mp.paper_mode, mp.content_origin,
                mp.total_marks, mp.duration_mins, mp.total_papers_analyzed,
                mp.reference_blueprint_title, mp.overall_competency_pct,
                mp.sections_json, mp.created_at
         from public.model_papers mp
         join public.subjects s on s.id = mp.subject_id
         order by mp.created_at desc
         limit 30`,
    activeSubject ? [activeSubject.id] : []
  ).catch(() => []);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel no-print flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              {activeSubject ? activeSubject.name : "All ICSE Class 10 Subjects"} • Phase 4
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              2027 Model Papers &amp; Timed Tests
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Generate full CISCE-blueprint practice papers in <strong>Easy</strong>,{" "}
              <strong>Medium</strong>, or <strong>Hard (Board Challenge)</strong> difficulty, then
              launch a Timed Test with automated step-wise grading &amp; Mark Disputes.
            </p>
          </div>

          <ExamCentreTabs
            activeTab="model"
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        </div>

        <div className="no-print">
          <SubjectSwitcher
            basePath="/exam-centre/model-papers"
            subjects={subjects}
            activeSlug={activeSubject ? activeSubject.slug : "all"}
            allowAll
          />
        </div>

        <ModelPapersClient
          subjects={subjects}
          activeSubjectId={activeSubject ? activeSubject.id : null}
          initialPapers={savedPapers}
        />
      </div>
    </AppShell>
  );
}
