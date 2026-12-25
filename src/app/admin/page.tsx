import Link from "next/link";
import { ArrowRight, BookMarked, CheckCircle2, Clock, UploadCloud, Video } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export default async function AdminOverviewPage() {
  const [profile, totalDocs, needsReviewDocs, publishedQuestions, draftQuestions] =
    await Promise.all([
      getCurrentProfile(),
      queryOne<{ count: string }>(`select count(*)::text as count from public.documents`),
      queryOne<{ count: string }>(
        `select count(*)::text as count from public.documents where extraction_status = 'needs_review'`
      ),
      queryOne<{ count: string }>(
        `select count(*)::text as count from public.questions where review_status = 'published'`
      ),
      queryOne<{ count: string }>(
        `select count(*)::text as count from public.questions where review_status in ('draft', 'in_review')`
      )
    ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-6">
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 sm:p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              Admin Console • All ICSE Class 10 Subjects
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Content Library &amp; Video Curation
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/syllabus" className="btn-secondary">
              <BookMarked className="h-4 w-4" /> Syllabus Taxonomy
            </Link>
            <Link href="/admin/videos" className="btn-secondary">
              <Video className="h-4 w-4 text-rose-600" /> Safe Videos
            </Link>
            <Link href="/admin/library" className="btn-primary text-xs">
              <UploadCloud className="h-4 w-4" /> Upload &amp; Manage PDFs
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card rounded-2xl p-5">
            <p className="text-xs font-medium text-slate-500">Uploaded PDFs</p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {Number(totalDocs?.count ?? 0)}
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <Clock className="h-3.5 w-3.5" /> Awaiting Tag Review
            </p>
            <p className="mt-2 text-3xl font-extrabold text-amber-700">
              {Number(needsReviewDocs?.count ?? 0)}
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Published Questions
            </p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-700">
              {Number(publishedQuestions?.count ?? 0)}
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <p className="text-xs font-medium text-slate-500">Draft Questions</p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {Number(draftQuestions?.count ?? 0)}
            </p>
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-base font-bold text-slate-900">Recommended CISCE Ingestion Order</h2>
          <ol className="mt-3 space-y-2 text-sm text-slate-600">
            <li>
              <strong>1. Official Syllabus PDF (optional)</strong> — Or upload any board paper
              directly; chapters &amp; topics are now auto-identified during extraction.
            </li>
            <li>
              <strong>2. Board Papers (2023–2026) &amp; 2027 Specimen Paper</strong> — Download
              from the built-in CISCE portal drawer, extract, auto-crop diagrams, and publish in one
              click.
            </li>
            <li>
              <strong>3. CISCE Pupil Performance Reports &amp; Safe Videos</strong> — Attach
              official marking schemes and curate trusted YouTube channels for the Phase 2 AI Tutor.
            </li>
          </ol>
          <div className="mt-4 flex flex-wrap gap-4">
            <Link
              href="/admin/library"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Go to Content Library <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/admin/videos"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              Manage Safe YouTube Videos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
