import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExtrasTabs } from "@/components/ExtrasTabs";
import { ParentViewClient, type SubjectProgressRow } from "@/components/ParentViewClient";
import { ParentLiveMonitor } from "@/components/ParentLiveMonitor";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function ParentViewPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const [
    subjects,
    paperCounts,
    masteryBySub,
    testsBySub,
    mistakesBySub,
    recentAttempts,
    vivaStats,
    recentViva,
    handwrittenStats,
    drillStats
  ] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<{ subject_id: string; cnt: string }>(
      `select subject_id, count(*)::text as cnt
       from public.documents
       where doc_type in ('board_paper', 'specimen_paper') and extraction_status = 'published'
       group by subject_id`
    ),
    query<{ subject_id: string; topics: string; avg_m: string }>(
      `select c.subject_id, count(*)::text as topics, coalesce(round(avg(m.mastery_score)), 0)::text as avg_m
       from public.student_topic_mastery m
       join public.topics t on t.id = m.topic_id
       join public.chapters c on c.id = t.chapter_id
       where m.user_id = $1
       group by c.subject_id`,
      [profile.id]
    ).catch(() => []),
    query<{ subject_id: string; cnt: string; avg_pct: string }>(
      `select subject_id, count(*)::text as cnt, coalesce(round(avg(percentage)), 0)::text as avg_pct
       from public.test_attempts
       where user_id = $1 and status = 'graded'
       group by subject_id`,
      [profile.id]
    ).catch(() => []),
    query<{ subject_id: string; active_cnt: string; due_cnt: string }>(
      `select subject_id,
              count(*) filter (where review_stage < 4)::text as active_cnt,
              count(*) filter (where review_stage < 4 and next_review_at <= now())::text as due_cnt
       from public.mistake_entries
       where user_id = $1
       group by subject_id`,
      [profile.id]
    ).catch(() => []),
    query<any>(
      `select a.id, a.paper_title, s.name as subject_name, a.difficulty,
              a.score_obtained, a.total_marks, a.percentage, a.submitted_at
       from public.test_attempts a
       join public.subjects s on s.id = a.subject_id
       where a.user_id = $1 and a.status = 'graded'
       order by a.submitted_at desc
       limit 10`,
      [profile.id]
    ).catch(() => []),
    queryOne<{ total: string; understood: string; partial: string; needs_help: string }>(
      `select count(*)::text as total,
              count(*) filter (where comprehension_status = 'understood')::text as understood,
              count(*) filter (where comprehension_status = 'partial')::text as partial,
              count(*) filter (where comprehension_status = 'needs_help')::text as needs_help
       from public.voice_viva_logs
       where user_id = $1`,
      [profile.id]
    ).catch(() => ({ total: "0", understood: "0", partial: "0", needs_help: "0" })),
    query<any>(
      `select v.id, v.comprehension_status, v.ai_feedback, v.created_at,
              t.name as topic_name, s.name as subject_name
       from public.voice_viva_logs v
       join public.topics t on t.id = v.topic_id
       join public.chapters c on c.id = t.chapter_id
       join public.subjects s on s.id = c.subject_id
       where v.user_id = $1
       order by v.created_at desc
       limit 6`,
      [profile.id]
    ).catch(() => []),
    queryOne<{ cnt: string; avg_pct: string }>(
      `select count(*)::text as cnt, coalesce(round(avg(percentage)), 0)::text as avg_pct
       from public.handwritten_submissions
       where user_id = $1`,
      [profile.id]
    ).catch(() => ({ cnt: "0", avg_pct: "0" })),
    queryOne<{ cnt: string; avg_pct: string }>(
      `select count(*)::text as cnt, coalesce(round(avg(percentage)), 0)::text as avg_pct
       from public.diagram_drill_attempts
       where user_id = $1`,
      [profile.id]
    ).catch(() => ({ cnt: "0", avg_pct: "0" }))
  ]);

  const paperMap = new Map(paperCounts.map((r) => [r.subject_id, Number(r.cnt)]));
  const masteryMap = new Map(
    masteryBySub.map((r) => [r.subject_id, { topics: Number(r.topics), avg: Number(r.avg_m) }])
  );
  const testMap = new Map(
    testsBySub.map((r) => [r.subject_id, { cnt: Number(r.cnt), avg: Number(r.avg_pct) }])
  );
  const mistakeMap = new Map(
    mistakesBySub.map((r) => [
      r.subject_id,
      { active: Number(r.active_cnt), due: Number(r.due_cnt) }
    ])
  );

  const subjectRows: SubjectProgressRow[] = subjects.map((s) => {
    const m = masteryMap.get(s.id);
    const t = testMap.get(s.id);
    const mk = mistakeMap.get(s.id);
    return {
      subject_name: s.name,
      cisce_code: s.cisce_code,
      papers_uploaded: paperMap.get(s.id) ?? 0,
      topics_practiced: m?.topics ?? 0,
      avg_mastery: m?.avg ?? 0,
      tests_taken: t?.cnt ?? 0,
      avg_test_pct: t ? t.avg : null,
      active_mistakes: mk?.active ?? 0
    };
  });

  const totalTests = subjectRows.reduce((sum, r) => sum + r.tests_taken, 0);
  const overdueMistakes = mistakesBySub.reduce((sum, r) => sum + Number(r.due_cnt), 0);

  const scoredVals: number[] = [];
  for (const r of subjectRows) {
    if (r.avg_test_pct !== null) scoredVals.push(r.avg_test_pct);
    if (r.topics_practiced > 0) scoredVals.push(r.avg_mastery);
  }
  const overallReadiness =
    scoredVals.length > 0
      ? Math.round(scoredVals.reduce((a, b) => a + b, 0) / scoredVals.length)
      : 0;

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="no-print glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              ICSE 10 • Executive Progress &amp; Focus Dashboard
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Parent / Teacher View
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Clean, printable overview of board readiness, Voice Viva concentration checks,
              handwritten OCR scores, and diagram drills across all {subjects.length} ICSE Class 10
              subjects.
            </p>
          </div>
          <ExtrasTabs />
        </div>

        <ParentLiveMonitor />

        <ParentViewClient
          studentName={profile.full_name || "ICSE Student"}
          targetYear={profile.target_exam_year || 2027}
          overallReadiness={overallReadiness}
          totalTests={totalTests}
          overdueMistakes={overdueMistakes}
          subjectRows={subjectRows}
          recentAttempts={recentAttempts}
          vivaSummary={{
            total: Number(vivaStats?.total) || 0,
            understood: Number(vivaStats?.understood) || 0,
            partial: Number(vivaStats?.partial) || 0,
            needs_help: Number(vivaStats?.needs_help) || 0
          }}
          recentViva={recentViva}
          handwrittenSummary={{
            count: Number(handwrittenStats?.cnt) || 0,
            avg_pct: Number(handwrittenStats?.avg_pct) || 0
          }}
          drillSummary={{
            count: Number(drillStats?.cnt) || 0,
            avg_pct: Number(drillStats?.avg_pct) || 0
          }}
        />
      </div>
    </AppShell>
  );
}
