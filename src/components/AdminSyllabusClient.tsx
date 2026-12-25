"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { ChapterRecord, TopicRecord } from "@/types/database";

interface ChapterWithTopics extends ChapterRecord {
  topics: TopicRecord[];
}

export function AdminSyllabusClient({
  subjectId,
  syllabusDocId,
  chapters
}: {
  subjectId: string;
  syllabusDocId: string | null;
  chapters: ChapterWithTopics[];
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [publishing, setPublishing] = useState(false);
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>(() =>
    chapters[0] ? { [chapters[0].id]: true } : {}
  );

  async function handlePublishAll() {
    setPublishing(true);
    try {
      const res = await fetch("/api/admin/syllabus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish_all",
          subject_id: subjectId,
          syllabus_doc_id: syllabusDocId
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to publish syllabus");
      notify({
        tone: "success",
        title: "Syllabus published",
        description: "Official chapters and topics are now locked as the tag taxonomy."
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Publish failed",
        description: err instanceof Error ? err.message : "Could not publish syllabus."
      });
    } finally {
      setPublishing(false);
    }
  }

  if (chapters.length === 0) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
        No syllabus chapters extracted yet. Upload the official CISCE Syllabus PDF for this subject in the
        Content Library and click <strong>Extract PDF</strong>.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <p className="text-xs text-slate-600">
          <strong>{chapters.length}</strong> chapters extracted from the official syllabus PDF.
          Publish to lock them as the canonical tag taxonomy.
        </p>
        <button
          type="button"
          disabled={publishing}
          onClick={handlePublishAll}
          className="btn-primary text-xs"
        >
          {publishing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          Publish Syllabus Taxonomy
        </button>
      </div>

      <div className="space-y-3">
        {chapters.map((ch) => {
          const isOpen = Boolean(openChapters[ch.id]);
          return (
            <div key={ch.id} className="glass-card rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setOpenChapters((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                }
                className="flex w-full items-center justify-between gap-2 px-5 py-4 text-left transition hover:bg-white/60"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">
                    Ch {ch.chapter_number}
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">{ch.name}</h2>
                  <span className="text-xs text-slate-400">({ch.topics.length} topics)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ch.review_status === "published"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {ch.review_status}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              <div className="disclosure-content" data-open={isOpen}>
                <div className="disclosure-inner">
                  <div className="border-t border-slate-200/60 px-5 py-4">
                    {ch.official_notes && (
                      <p className="mb-3 text-xs text-slate-500">{ch.official_notes}</p>
                    )}
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {ch.topics.map((tp) => (
                        <li
                          key={tp.id}
                          className="rounded-xl bg-white/80 p-3 text-xs ring-1 ring-slate-200/70"
                        >
                          <div className="font-semibold text-slate-900">{tp.name}</div>
                          {tp.subtopics?.length > 0 && (
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                              {tp.subtopics.join(" • ")}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
