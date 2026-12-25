import Link from "next/link";
import { Sparkles, UploadCloud } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SubjectSwitcher } from "@/components/SubjectSwitcher";
import { TutorHubClient } from "@/components/TutorHubClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import type { ChapterRecord, StudentTopicMastery, Subject, TopicRecord } from "@/types/database";

export default async function TutorHubPage({
  searchParams
}: {
  searchParams?: { subject?: string };
}) {
  const activeSlug = searchParams?.subject || "all";

  const [profile, subjects] = await Promise.all([
    getCurrentProfile(),
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`)
  ]);

  const activeSubject =
    activeSlug !== "all" ? subjects.find((s) => s.slug === activeSlug) ?? null : null;

  const [chapters, topics, masteryRows] = await Promise.all([
    query<ChapterRecord>(
      activeSubject
        ? `select * from public.chapters
           where review_status = 'published' and subject_id = $1
           order by sort_order asc, chapter_number asc`
        : `select * from public.chapters
           where review_status = 'published'
           order by sort_order asc, chapter_number asc`,
      activeSubject ? [activeSubject.id] : []
    ),
    query<TopicRecord>(
      activeSubject
        ? `select t.* from public.topics t
           join public.chapters c on c.id = t.chapter_id
           where c.review_status = 'published' and t.review_status = 'published'
             and c.subject_id = $1
           order by t.sort_order asc`
        : `select t.* from public.topics t
           join public.chapters c on c.id = t.chapter_id
           where c.review_status = 'published' and t.review_status = 'published'
           order by t.sort_order asc`,
      activeSubject ? [activeSubject.id] : []
    ),
    profile
      ? query<StudentTopicMastery>(
          activeSubject
            ? `select * from public.student_topic_mastery where user_id = $1 and subject_id = $2`
            : `select * from public.student_topic_mastery where user_id = $1`,
          activeSubject ? [profile.id, activeSubject.id] : [profile.id]
        )
      : Promise.resolve([])
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <section className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-indigo-500/15 blur-2xl" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700 ring-1 ring-indigo-200/70">
                <Sparkles className="h-3 w-3" />
                ICSE 10 • AI Tutor &amp; Exact-Timestamp Safe Videos
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {activeSubject ? `${activeSubject.name} AI Tutor` : "ICSE Class 10 AI Tutor"}
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Start with a quick 0–100% diagnostic, master every concept through the 4-stage ICSE
                teaching loop, and jump straight to the exact topic timestamp in safe videos.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-amber-50/90 px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200/80 sm:self-auto">
              AI practice — grounded in your uploaded CISCE library
            </span>
          </div>
        </section>

        <SubjectSwitcher
          basePath="/tutor"
          subjects={subjects}
          activeSlug={activeSubject ? activeSubject.slug : "all"}
          allowAll
        />

        {chapters.length === 0 || topics.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No published {activeSubject ? activeSubject.name : "ICSE"} topics yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
              Topics unlock automatically as soon as an admin uploads and publishes an official
              CISCE syllabus PDF or any board/specimen question paper for{" "}
              {activeSubject ? activeSubject.name : "that subject"}.
            </p>
            {profile?.role === "admin" && (
              <Link href="/admin/library" className="btn-primary mt-5 inline-flex">
                <UploadCloud className="h-4 w-4" />
                Open Admin Content Library
              </Link>
            )}
          </div>
        ) : (
          <TutorHubClient chapters={chapters} topics={topics} masteryRows={masteryRows} />
        )}
      </div>
    </AppShell>
  );
}
