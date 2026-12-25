import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { RevisionSheetsClient } from "@/components/RevisionSheetsClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function RevisionSheetsPage({
  searchParams
}: {
  searchParams: { subject?: string };
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [subjects, chapters, sheets] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<{ subject_id: string; name: string }>(
      `select subject_id, name from public.chapters where review_status = 'published' order by chapter_number asc, name asc`
    ).catch(() => []),
    query<any>(
      `select r.*, s.name as subject_name, s.slug as subject_slug
       from public.revision_sheets r
       join public.subjects s on s.id = r.subject_id
       order by r.created_at desc`
    ).catch(() => [])
  ]);

  const chaptersBySubject: Record<string, string[]> = {};
  for (const ch of chapters) {
    if (!chaptersBySubject[ch.subject_id]) chaptersBySubject[ch.subject_id] = [];
    if (!chaptersBySubject[ch.subject_id].includes(ch.name)) {
      chaptersBySubject[ch.subject_id].push(ch.name);
    }
  }

  const matchedSubject = searchParams?.subject
    ? subjects.find((s) => s.slug === searchParams.subject)
    : undefined;

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="no-print glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Rapid Exam-Eve Revision
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              One-Page Printable Revision Sheets
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              High-density chapter summaries grounded in your uploaded CISCE board questions and
              examiner comments.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <RevisionSheetsClient
          subjects={subjects}
          chaptersBySubject={chaptersBySubject}
          initialSheets={sheets}
          defaultSubjectId={matchedSubject?.id}
        />
      </div>
    </AppShell>
  );
}
