import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AiChatClient } from "@/components/AiChatClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function AskAiChatPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [subjects, threads] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<any>(
      `select t.*, s.name as subject_name, s.slug as subject_slug
       from public.ai_chat_threads t
       left join public.subjects s on s.id = t.subject_id
       where t.user_id = $1
       order by t.updated_at desc
       limit 30`,
      [profile.id]
    ).catch(() => [])
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-4">
        <div className="glass-panel rounded-3xl px-6 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
            Dedicated ICSE Study Assistant • All {subjects.length} Subjects
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold text-slate-900">
            Ask AI — Instant Topic &amp; Revision Chat
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            Ask doubts, revise any chapter in 60 seconds, or snap a textbook question right here so
            you never have to switch tabs.
          </p>
        </div>

        <AiChatClient subjects={subjects} initialThreads={threads} />
      </div>
    </AppShell>
  );
}
