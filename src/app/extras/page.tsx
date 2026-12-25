import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { MistakeNotebookClient, type MistakeItem } from "@/components/MistakeNotebookClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function MistakeNotebookPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [subjects, mistakes] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<MistakeItem>(
      `select m.*, s.name as subject_name, s.slug as subject_slug
       from public.mistake_entries m
       join public.subjects s on s.id = m.subject_id
       where m.user_id = $1
       order by
         case when m.review_stage < 4 and m.next_review_at <= now() then 0 else 1 end asc,
         m.next_review_at asc,
         m.created_at desc`,
      [profile.id]
    ).catch(() => [])
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Revision &amp; Mastery Suite • All {subjects.length} ICSE Subjects
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Mistake Notebook (1 / 3 / 7 / 21-Day Spaced Repetition)
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Every missed Timed Test question is logged automatically so you revisit it at 1, 3, 7,
              and 21 days until locked in.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <MistakeNotebookClient subjects={subjects} initialMistakes={mistakes} />
      </div>
    </AppShell>
  );
}
