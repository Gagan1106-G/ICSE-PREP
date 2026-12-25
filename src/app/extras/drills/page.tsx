import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { DiagramDrillsClient } from "@/components/DiagramDrillsClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";

export default async function DiagramDrillsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const attempts = await query<any>(
    `select d.*, s.name as subject_name
     from public.diagram_drill_attempts d
     join public.subjects s on s.id = d.subject_id
     where d.user_id = $1
     order by d.created_at desc
     limit 20`,
    [profile.id]
  ).catch(() => []);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Visual Labeling &amp; Map Mastery
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Interactive Diagram &amp; Map Labeling Drills
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Practice Geography India Map pins, Physics ray diagrams, Biology organs, and Chemistry
              industrial setups with instant CISCE examiner labeling feedback.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <DiagramDrillsClient initialAttempts={attempts} />
      </div>
    </AppShell>
  );
}
