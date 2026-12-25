import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TutorWorkspaceClient } from "@/components/TutorWorkspaceClient";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getGroundedTopicContext } from "@/lib/tutor";
import { isYoutubeApiConfigured } from "@/lib/youtube";
import type {
  StudentTopicMastery,
  TopicVideoRecord,
  TutorChatMessage,
  TutorLessonPack
} from "@/types/database";

export default async function TutorTopicPage({
  params
}: {
  params: { topicId: string };
}) {
  const { topicId } = params;
  const profile = await getCurrentProfile();

  const ctx = await getGroundedTopicContext(topicId);
  if (!ctx) notFound();

  const [mastery, session, videos] = await Promise.all([
    profile
      ? queryOne<StudentTopicMastery>(
          `select * from public.student_topic_mastery where user_id = $1 and topic_id = $2`,
          [profile.id, topicId]
        )
      : Promise.resolve(null),
    profile
      ? queryOne<{
          lesson_cache: TutorLessonPack | null;
          messages: TutorChatMessage[] | null;
        }>(
          `select lesson_cache, messages from public.tutor_sessions where user_id = $1 and topic_id = $2`,
          [profile.id, topicId]
        )
      : Promise.resolve(null),
    query<TopicVideoRecord>(
      profile?.role === "admin"
        ? `select * from public.topic_videos where topic_id = $1 and approval_status <> 'rejected' order by created_at desc`
        : `select * from public.topic_videos where topic_id = $1 and approval_status = 'approved' order by created_at desc`,
      [topicId]
    )
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <Link
            href="/tutor"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI Tutor
          </Link>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Ch {ctx.chapter_number}: {ctx.chapter_name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
              <Sparkles className="h-3 w-3" />
              AI practice
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-slate-900">{ctx.topic_name}</h1>
          {ctx.sample_official_questions.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              Grounded in {ctx.sample_official_questions.length} stored official CISCE question(s)
              and {ctx.official_chunks.length} syllabus/examiner reference chunk(s).
            </p>
          )}
        </div>

        <TutorWorkspaceClient
          topicId={ctx.topic_id}
          subjectName={ctx.subject_name}
          chapterName={ctx.chapter_name}
          topicName={ctx.topic_name}
          initialMastery={mastery}
          initialLesson={session?.lesson_cache ?? null}
          initialMessages={Array.isArray(session?.messages) ? session.messages : []}
          initialVideos={videos}
          youtubeApiConfigured={isYoutubeApiConfigured()}
          isAdmin={profile?.role === "admin"}
        />
      </div>
    </AppShell>
  );
}
