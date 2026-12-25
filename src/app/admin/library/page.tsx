import { AppShell } from "@/components/AppShell";
import { AdminLibraryClient } from "@/components/AdminLibraryClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { DocumentRecord, Subject } from "@/types/database";

export default async function AdminLibraryPage() {
  const [profile, subjects, documents] = await Promise.all([
    getCurrentProfile(),
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<DocumentRecord>(
      `select d.*, s.name as subject_name, s.slug as subject_slug
       from public.documents d
       join public.subjects s on s.id = d.subject_id
       order by d.created_at desc`
    )
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-4">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
            Admin Console • All ICSE Class 10 Subjects
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Content Library</h1>
        </div>
        <AdminLibraryClient subjects={subjects} initialDocuments={documents} />
      </div>
    </AppShell>
  );
}
