import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { HandwrittenGraderClient } from "@/components/HandwrittenGraderClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function HandwrittenGraderPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [subjects, submissions] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<any>(
      `select h.*, s.name as subject_name, s.slug as subject_slug
       from public.handwritten_submissions h
       join public.subjects s on s.id = h.subject_id
       where h.user_id = $1
       order by h.created_at desc
       limit 20`,
      [profile.id]
    ).catch(() => [])
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Multimodal OCR &amp; Board Grading
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Handwritten Answer Sheet Grader
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Upload a photo of your written ICSE notebook answer to get instant OCR transcription,
              step-wise CISCE marks, presentation tips, and 1-click Mistake Notebook logging.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <HandwrittenGraderClient subjects={subjects} initialSubmissions={submissions} />
      </div>
    </AppShell>
  );
}
