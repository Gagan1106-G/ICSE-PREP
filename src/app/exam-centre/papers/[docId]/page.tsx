import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PaperBrowserClient } from "@/components/PaperBrowserClient";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getStorageApiUrl } from "@/lib/storage";
import { DOC_TYPE_LABELS } from "@/lib/utils";
import type {
  ChapterRecord,
  DocType,
  DocumentRecord,
  QuestionRecord,
  TopicRecord
} from "@/types/database";

export default async function PaperDetailPage({
  params
}: {
  params: { docId: string };
}) {
  const { docId } = params;
  const profile = await getCurrentProfile();

  const doc = await queryOne<DocumentRecord>(
    `select * from public.documents where id = $1 and extraction_status = 'published'`,
    [docId]
  );
  if (!doc) notFound();

  const [questions, chapters, topics] = await Promise.all([
    query<QuestionRecord>(
      `select * from public.questions
       where document_id = $1 and review_status = 'published'
       order by sort_order asc`,
      [docId]
    ),
    query<ChapterRecord>(
      `select * from public.chapters
       where subject_id = $1
         and (review_status = 'published' or id in (
           select distinct chapter_id from public.questions where document_id = $2 and chapter_id is not null
         ))
       order by sort_order asc`,
      [doc.subject_id, docId]
    ),
    query<TopicRecord>(
      `select t.* from public.topics t
       join public.chapters c on c.id = t.chapter_id
       where c.subject_id = $1
         and (t.review_status = 'published' or t.id in (
           select distinct topic_id from public.questions where document_id = $2 and topic_id is not null
         ))
       order by t.sort_order asc`,
      [doc.subject_id, docId]
    )
  ]);

  const questionsWithUrls = questions.map((q) => ({
    ...q,
    diagram_signed_urls: (q.diagram_paths || []).map((p) =>
      getStorageApiUrl("question-diagrams", p)
    )
  }));

  const meta = doc.paper_meta || {};

  return (
    <AppShell profile={profile}>
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <Link
            href="/exam-centre"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Exam Centre
          </Link>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
              <Calendar className="h-3 w-3" /> {doc.exam_year}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {DOC_TYPE_LABELS[doc.doc_type as DocType]}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{doc.title}</h1>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
            {meta.total_marks && <span>Total: {meta.total_marks} marks</span>}
            {meta.duration_mins && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {meta.duration_mins} mins
              </span>
            )}
            {meta.reading_time_mins && <span>+{meta.reading_time_mins} mins reading time</span>}
          </div>
        </div>

        <PaperBrowserClient
          questions={questionsWithUrls}
          chapters={chapters}
          topics={topics}
        />
      </div>
    </AppShell>
  );
}
