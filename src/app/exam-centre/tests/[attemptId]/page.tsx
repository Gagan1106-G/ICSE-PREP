import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TimedTestClient } from "@/components/TimedTestClient";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export default async function TimedTestPage({
  params
}: {
  params: { attemptId: string };
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const attempt = await queryOne<{
    id: string;
    paper_title: string;
    difficulty: "easy" | "medium" | "hard";
    total_marks: number;
    duration_mins: number;
    status: string;
    paper_snapshot_json: any[];
    answers_json: Record<string, string>;
  }>(
    `select id, paper_title, difficulty, total_marks, duration_mins, status,
            paper_snapshot_json, answers_json
     from public.test_attempts
     where id = $1 and user_id = $2`,
    [params.attemptId, profile.id]
  );

  if (!attempt) notFound();

  if (attempt.status === "graded") {
    redirect(`/exam-centre/reports?attempt=${encodeURIComponent(attempt.id)}`);
  }

  return (
    <AppShell profile={profile}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/exam-centre/model-papers"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Model Papers
          </Link>
        </div>

        <TimedTestClient
          attemptId={attempt.id}
          paperTitle={attempt.paper_title}
          difficulty={attempt.difficulty}
          totalMarks={Number(attempt.total_marks)}
          durationMins={Number(attempt.duration_mins)}
          sections={Array.isArray(attempt.paper_snapshot_json) ? attempt.paper_snapshot_json : []}
          initialAnswers={attempt.answers_json || {}}
        />
      </div>
    </AppShell>
  );
}
