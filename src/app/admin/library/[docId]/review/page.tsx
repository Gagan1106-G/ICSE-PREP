import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AdminReviewWorkbench } from "@/components/AdminReviewWorkbench";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type {
  ChapterRecord,
  DocumentRecord,
  QuestionRecord,
  TopicRecord
} from "@/types/database";

export default async function AdminDocumentReviewPage({
  params
}: {
  params: { docId: string };
}) {
  const { docId } = params;
  const profile = await getCurrentProfile();

  const doc = await queryOne<DocumentRecord>(
    `select * from public.documents where id = $1`,
    [docId]
  );
  if (!doc) notFound();

  const [questions, chapters, topics] = await Promise.all([
    query<QuestionRecord>(
      `select * from public.questions where document_id = $1 order by sort_order asc`,
      [docId]
    ),
    query<ChapterRecord>(
      `select * from public.chapters where subject_id = $1 order by sort_order asc`,
      [doc.subject_id]
    ),
    query<TopicRecord>(`select * from public.topics order by sort_order asc`)
  ]);

  return (
    <AppShell profile={profile}>
      <div className="space-y-4">
        <Link
          href="/admin/library"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Content Library
        </Link>
        <AdminReviewWorkbench
          document={doc}
          initialQuestions={questions}
          chapters={chapters}
          topics={topics}
        />
      </div>
    </AppShell>
  );
}
