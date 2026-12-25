import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Camera,
  ClipboardCheck,
  Compass,
  FileCheck2,
  Flame,
  Map as MapIcon,
  Radio,
  Shield,
  Sparkles,
  Target,
  UploadCloud,
  Video
} from "lucide-react";
import { AppShell, type SmartNotice } from "@/components/AppShell";
import { HomeProgressivePanels } from "@/components/HomeProgressivePanels";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type { Subject } from "@/types/database";

export default async function HomePage() {
  const profile = await getCurrentProfile();

  const [subjects, paperCounts, chapterCounts, pendingRow, masterySummary] = await Promise.all([
    query<Subject>(`select * from public.subjects where is_active = true order by name asc`),
    query<{ subject_id: string; count: string }>(
      `select subject_id, count(*)::text as count
       from public.documents
       where doc_type in ('board_paper', 'specimen_paper') and extraction_status = 'published'
       group by subject_id`
    ),
    query<{ subject_id: string; count: string }>(
      `select subject_id, count(*)::text as count
       from public.chapters
       where review_status = 'published'
       group by subject_id`
    ),
    profile?.role === "admin"
      ? queryOne<{ count: string }>(
          `select count(*)::text as count from public.documents where extraction_status = 'needs_review'`
        )
      : Promise.resolve({ count: "0" }),
    profile
      ? queryOne<{ practiced: string; avg_mastery: string }>(
          `select count(*)::text as practiced,
                  coalesce(round(avg(mastery_score)), 0)::text as avg_mastery
           from public.student_topic_mastery
           where user_id = $1`,
          [profile.id]
        ).catch(() => ({ practiced: "0", avg_mastery: "0" }))
      : Promise.resolve({ practiced: "0", avg_mastery: "0" })
  ]);

  const paperMap = new Map(paperCounts.map((r) => [r.subject_id, Number(r.count)]));
  const chapterMap = new Map(chapterCounts.map((r) => [r.subject_id, Number(r.count)]));
  const totalPapers = paperCounts.reduce((sum, r) => sum + Number(r.count), 0);
  const pendingReviewCount = Number(pendingRow?.count ?? 0);
  const practicedTopics = Number(masterySummary?.practiced ?? 0);
  const avgMastery = Number(masterySummary?.avg_mastery ?? 0);

  const notices: SmartNotice[] = [];
  if (profile?.role === "admin" && pendingReviewCount > 0) {
    notices.push({
      id: "pending-review",
      title: `${pendingReviewCount} PDF(s) awaiting tag review`,
      body: "Verify extracted questions side-by-side with the live PDF to publish them.",
      href: "/admin/library",
      actionLabel: "Review now",
      tone: "warning"
    });
  }
  if (totalPapers === 0) {
    notices.push({
      id: "zero-papers",
      title: "Ready for your first official CISCE PDF",
      body:
        profile?.role === "admin"
          ? "Upload any ICSE Class 10 subject syllabus or board paper in Admin → Content Library."
          : "Sign out and select Admin on the login screen to upload official PDFs.",
      href: profile?.role === "admin" ? "/admin/library" : "/login",
      actionLabel: profile?.role === "admin" ? "Open Content Library" : "Switch to Admin",
      tone: "info"
    });
  } else {
    notices.push({
      id: "all-features-live",
      title: "Ask AI Chatbot, Voice Tutor, Handwritten OCR & Parent Monitor Ready!",
      body: "Ask doubts in any ICSE subject without leaving the app, grade handwritten answers, or track live focus.",
      href: "/chat",
      actionLabel: "Open Ask AI",
      tone: "success"
    });
  }

  return (
    <AppShell profile={profile} notices={notices}>
      <div className="space-y-6">
        <section className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-brand-500/15 blur-2xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 ring-1 ring-brand-200/70">
                <Sparkles className="h-3 w-3" />
                ICSE Class 10 • {subjects.length} Subjects • Complete Board Suite • Target{" "}
                {profile?.target_exam_year ?? 2027}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Welcome{profile?.display_name ? `, ${profile.display_name}` : ""}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                Analyze real CISCE board patterns, generate Easy/Medium/Hard Model Papers, practice
                with the Voice Tutor &amp; Ask AI Study Chatbot, grade handwritten sheets, and
                follow your personalized mastery roadmap.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-xl bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
                Role: <span className="capitalize text-brand-700">{profile?.role ?? "student"}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Top Quick-Action Cards */}
        <section className="grid gap-5 md:grid-cols-3">
          <div className="glass-card-interactive group relative flex flex-col justify-between overflow-hidden rounded-3xl p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 via-indigo-500 to-sky-400" />
            <div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white shadow-glow">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <h2 className="mt-3.5 text-lg font-bold text-slate-900">
                Exam Centre, Model Papers &amp; Tests
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {totalPapers} published paper{totalPapers === 1 ? "" : "s"} • Pattern Analysis,
                Easy/Medium/Hard Model Papers, Timed Tests &amp; Reports.
              </p>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <Link href="/exam-centre/model-papers" className="btn-primary w-full text-xs">
                Open Model Papers &amp; Timed Tests
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <div className="grid grid-cols-3 gap-1.5">
                <Link
                  href="/exam-centre/analysis"
                  className="btn-secondary justify-center py-1.5 text-[11px]"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-brand-600" />
                  Analysis
                </Link>
                <Link
                  href="/exam-centre/important"
                  className="btn-secondary justify-center py-1.5 text-[11px]"
                >
                  <Flame className="h-3.5 w-3.5 text-rose-500" />
                  Important
                </Link>
                <Link
                  href="/exam-centre/reports"
                  className="btn-secondary justify-center py-1.5 text-[11px]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Reports
                </Link>
              </div>
            </div>
          </div>

          <div className="glass-card-interactive group relative flex flex-col justify-between overflow-hidden rounded-3xl p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-400" />
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                  <Target className="h-3 w-3" /> {avgMastery}% Mastery
                </span>
              </div>
              <h2 className="mt-3.5 text-lg font-bold text-slate-900">
                AI Voice Tutor &amp; 1M–4M Flashcards
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {practicedTopics} topic{practicedTopics === 1 ? "" : "s"} practiced • Female/Male
                voice tutor, Two-Way Voice Viva, marks-wise flashcards &amp; safe videos.
              </p>
            </div>
            <Link href="/tutor" className="btn-dark mt-5 w-full text-xs">
              Open AI Tutor
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="glass-card-interactive group relative flex flex-col justify-between overflow-hidden rounded-3xl p-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-400" />
            <div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
                <Bot className="h-5 w-5" />
              </span>
              <h2 className="mt-3.5 text-lg font-bold text-slate-900">
                Ask AI Study Chatbot
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Dedicated ChatGPT/Gemini-style ICSE doubt solver with saved chat threads, photo
                upload, mic input &amp; voice read-aloud — zero tab switching.
              </p>
            </div>
            <div className="mt-5 flex gap-2">
              <Link href="/chat" className="btn-primary flex-1 text-xs">
                Open Ask AI
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              {profile?.role === "admin" && (
                <Link href="/admin/library" className="btn-secondary px-3 text-xs" title="Admin PDFs">
                  <Shield className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* Smart Study Tools Quick-Launch Strip */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/extras/roadmap"
            className="glass-card-interactive flex items-center gap-3 rounded-2xl p-4"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70">
              <MapIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900">Subject Roadmap</p>
              <p className="truncate text-[11px] text-slate-500">4-phase mastery path</p>
            </div>
          </Link>

          <Link
            href="/extras/handwritten"
            className="glass-card-interactive flex items-center gap-3 rounded-2xl p-4"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <Camera className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900">Handwritten OCR</p>
              <p className="truncate text-[11px] text-slate-500">Photo → CISCE grading</p>
            </div>
          </Link>

          <Link
            href="/extras/drills"
            className="glass-card-interactive flex items-center gap-3 rounded-2xl p-4"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
              <Compass className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900">Diagram &amp; Map Drills</p>
              <p className="truncate text-[11px] text-slate-500">8 ICSE + custom AI drills</p>
            </div>
          </Link>

          <Link
            href="/extras/parent"
            className="glass-card-interactive flex items-center gap-3 rounded-2xl p-4"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
              <Radio className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900">Parent Live Monitor</p>
              <p className="truncate text-[11px] text-slate-500">Focus alerts &amp; report</p>
            </div>
          </Link>
        </section>

        {/* Admin Quick Bar if Admin */}
        {profile?.role === "admin" && (
          <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
            <div className="flex items-center gap-2.5 text-xs">
              <Shield className="h-4 w-4 text-brand-600" />
              <span className="font-bold text-slate-900">Admin Console:</span>
              <span className="text-slate-600">
                Upload official CISCE PDFs or curate safe YouTube channels.
              </span>
            </div>
            <div className="flex gap-2">
              <Link href="/admin/library" className="btn-dark py-1.5 text-xs">
                <UploadCloud className="h-3.5 w-3.5" /> PDFs
              </Link>
              <Link href="/admin/videos" className="btn-secondary py-1.5 text-xs">
                <Video className="h-3.5 w-3.5 text-rose-600" /> Videos
              </Link>
            </div>
          </section>
        )}

        {/* All Active ICSE Class 10 Subjects Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              ICSE Class 10 Subjects ({subjects.length})
            </h2>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((sub) => {
              const pCount = paperMap.get(sub.id) ?? 0;
              const cCount = chapterMap.get(sub.id) ?? 0;
              return (
                <div
                  key={sub.id}
                  className="glass-card-interactive flex flex-col justify-between rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-200/70">
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">{sub.name}</h3>
                        <p className="text-[11px] text-slate-500">
                          CISCE Code {sub.cisce_code} • {pCount} paper{pCount === 1 ? "" : "s"} •{" "}
                          {cCount} chapter{cCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 flex gap-1.5 border-t border-slate-200/60 pt-3">
                    <Link
                      href={`/exam-centre?subject=${encodeURIComponent(sub.slug)}`}
                      className="btn-secondary flex-1 justify-center py-1.5 text-[11px]"
                    >
                      Papers
                    </Link>
                    <Link
                      href={`/exam-centre/model-papers?subject=${encodeURIComponent(sub.slug)}`}
                      className="btn-secondary flex-1 justify-center py-1.5 text-[11px]"
                    >
                      Model
                    </Link>
                    <Link
                      href={`/tutor?subject=${encodeURIComponent(sub.slug)}`}
                      className="btn-primary flex-1 justify-center py-1.5 text-[11px]"
                    >
                      Tutor
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <HomeProgressivePanels
          isAdmin={profile?.role === "admin"}
          publishedPapers={totalPapers}
        />
      </div>
    </AppShell>
  );
}
