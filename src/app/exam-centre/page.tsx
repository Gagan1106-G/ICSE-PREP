import Link from "next/link";
import { ArrowRight, Calendar, Clock, FileText, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExamCentreTabs } from "@/components/ExamCentreTabs";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import { DOC_TYPE_LABELS } from "@/lib/utils";
import type { DocType, DocumentRecord, Subject } from "@/types/database";

export default async function ExamCentrePage({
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

  const papers = await query<DocumentRecord>(
    activeSubject
      ? `select d.id, d.subject_id, s.name as subject_name, s.slug as subject_slug,
                d.title, d.doc_type, d.exam_year, d.paper_meta, d.published_at
         from public.documents d
         join public.subjects s on s.id = d.subject_id
         where d.doc_type in ('board_paper', 'specimen_paper')
           and d.extraction_status = 'published'
           and d.subject_id = $1
         order by d.exam_year desc`
      : `select d.id, d.subject_id, s.name as subject_name, s.slug as subject_slug,
                d.title, d.doc_type, d.exam_year, d.paper_meta, d.published_at
         from public.documents d
         join public.subjects s on s.id = d.subject_id
         where d.doc_type in ('board_paper', 'specimen_paper')
           and d.extraction_status = 'published'
         order by d.exam_year desc, s.name asc`,
    activeSubject ? [activeSubject.id] : []
  );

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              {activeSubject ? activeSubject.name : "All ICSE Class 10 Subjects"} • Exam Centre
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Past &amp; Specimen Papers
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Opens in strict Exam Mode by default — switch to Practice Mode for board-standard
              step-wise solutions, or open Pattern Analysis &amp; Important Questions.
            </p>
          </div>

          <ExamCentreTabs
            activeTab="papers"
            subjectSlug={activeSubject ? activeSubject.slug : "all"}
          />
        </div>

        <SubjectSwitcher
          basePath="/exam-centre"
          subjects={subjects}
          activeSlug={activeSubject ? activeSubject.slug : "all"}
          allowAll
        />

        {papers.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <FileText className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No published {activeSubject ? activeSubject.name : "ICSE"} papers yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
              To keep content 100% grounded, no sample questions are pre-loaded. Once an admin
              uploads and publishes official CISCE PDFs for{" "}
              {activeSubject ? activeSubject.name : "any subject"}, they will appear here.
            </p>
            {profile?.role === "admin" ? (
              <Link href="/admin/library" className="btn-dark mt-5 inline-flex">
                Upload Official PDFs
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Sign out and choose <strong>Admin</strong> on the login page to upload PDFs.
              </p>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {papers.map((paper) => {
              const meta = paper.paper_meta || {};
              return (
                <Link
                  key={paper.id}
                  href={`/exam-centre/papers/${paper.id}`}
                  className="glass-card-interactive group flex flex-col justify-between rounded-3xl p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200/70">
                          <Calendar className="h-3 w-3" />
                          {paper.exam_year}
                        </span>
                        {paper.subject_name && (
                          <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                            {paper.subject_name}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {DOC_TYPE_LABELS[paper.doc_type as DocType]}
                      </span>
                    </div>
                    <h2 className="mt-3.5 text-base font-bold text-slate-900 transition-colors group-hover:text-brand-700">
                      {paper.title}
                    </h2>
                    <div className="mt-2.5 flex flex-wrap gap-2 text-xs text-slate-500">
                      {meta.total_marks && (
                        <span className="rounded-lg bg-white/80 px-2 py-0.5 font-medium ring-1 ring-slate-200/70">
                          {meta.total_marks} marks
                        </span>
                      )}
                      {meta.duration_mins && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2 py-0.5 font-medium ring-1 ring-slate-200/70">
                          <Clock className="h-3 w-3" /> {meta.duration_mins} mins
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-200/60 pt-3 text-xs font-semibold text-brand-600">
                    <span>Open Paper Browser</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
