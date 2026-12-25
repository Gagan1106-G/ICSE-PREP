import { AppShell } from "@/components/AppShell";
import { AdminSyllabusClient } from "@/components/AdminSyllabusClient";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type { ChapterRecord, Subject, TopicRecord } from "@/types/database";

export default async function AdminSyllabusPage({
  searchParams
}: {
  searchParams?: { subject?: string };
}) {
  const [profile, subjects] = await Promise.all([
    getCurrentProfile(),
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`)
  ]);

  const activeSubject =
    subjects.find((s) => s.slug === searchParams?.subject) ??
    subjects.find((s) => s.slug === "physics") ??
    subjects[0] ??
    null;

  const [latestSyllabus, chapters, topics] = await Promise.all([
    activeSubject
      ? queryOne<{ id: string }>(
          `select id from public.documents
           where subject_id = $1 and doc_type = 'syllabus'
           order by created_at desc limit 1`,
          [activeSubject.id]
        )
      : Promise.resolve(null),
    activeSubject
      ? query<ChapterRecord>(
          `select * from public.chapters where subject_id = $1 order by sort_order asc`,
          [activeSubject.id]
        )
      : Promise.resolve([]),
    query<TopicRecord>(`select * from public.topics order by sort_order asc`)
  ]);

  const chaptersWithTopics = chapters.map((ch) => ({
    ...ch,
    topics: topics.filter((t) => t.chapter_id === ch.id)
  }));

  return (
    <AppShell profile={profile}>
      <div className="space-y-4">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
            Admin Console • {activeSubject?.name ?? "All Subjects"}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Official Syllabus Taxonomy
          </h1>
        </div>

        <SubjectSwitcher
          basePath="/admin/syllabus"
          subjects={subjects}
          activeSlug={activeSubject?.slug ?? "physics"}
          allowAll={false}
        />

        <AdminSyllabusClient
          subjectId={activeSubject?.id ?? ""}
          syllabusDocId={latestSyllabus?.id ?? null}
          chapters={chaptersWithTopics}
        />
      </div>
    </AppShell>
  );
}
