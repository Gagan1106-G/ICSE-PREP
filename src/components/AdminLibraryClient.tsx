"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  FileUp,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Tag,
  Trash2
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { DOC_TYPE_LABELS } from "@/lib/utils";
import type { DocType, DocumentRecord, Subject } from "@/types/database";

export function AdminLibraryClient({
  subjects,
  initialDocuments
}: {
  subjects: Subject[];
  initialDocuments: DocumentRecord[];
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments);
  const [portalOpen, setPortalOpen] = useState(initialDocuments.length === 0);
  const [uploadOpen, setUploadOpen] = useState(initialDocuments.length === 0);
  const [subjectId, setSubjectId] = useState<string>(
    subjects.find((s) => s.slug === "physics")?.id ?? subjects[0]?.id ?? ""
  );
  const [filterSubjectId, setFilterSubjectId] = useState<string>("all");
  const [docType, setDocType] = useState<DocType>("board_paper");
  const [examYear, setExamYear] = useState<number>(2026);
  const [title, setTitle] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const selectedSubject = subjectMap.get(subjectId) ?? subjects[0];
  const subjectName = selectedSubject?.name ?? "Physics";

  const filteredDocuments = useMemo(() => {
    if (filterSubjectId === "all") return documents;
    return documents.filter((d) => d.subject_id === filterSubjectId);
  }, [documents, filterSubjectId]);

  function buildOfficialSearchUrl(querySuffix: string) {
    const q = `site:cisce.org ICSE Class 10 ${subjectName} ${querySuffix}`;
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !subjectId) return;
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("subject_id", subjectId);
      formData.append("doc_type", docType);
      formData.append("exam_year", String(examYear));
      if (title.trim()) formData.append("title", title.trim());

      const res = await fetch("/api/admin/documents", {
        method: "POST",
        body: formData
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");

      const uploadedDoc: DocumentRecord = {
        ...json.document,
        subject_name: subjectMap.get(json.document.subject_id)?.name ?? subjectName
      };

      setDocuments((prev) => [uploadedDoc, ...prev]);
      setFile(null);
      setTitle("");
      setUploadOpen(false);
      notify({
        tone: "success",
        title: "PDF uploaded",
        description:
          'Click "Extract PDF" to parse questions, auto-tag chapters & topics, crop diagrams, and draft board-exam answers.'
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Could not upload PDF."
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleExtract(docId: string) {
    setExtractingId(docId);
    notify({
      tone: "info",
      title: "Extracting PDF with Gemini",
      description:
        "Parsing questions, auto-identifying chapters & topics, cropping diagrams, and drafting marks-wise answers..."
    });

    try {
      const res = await fetch(`/api/admin/documents/${docId}/extract`, {
        method: "POST"
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Extraction failed");

      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                extraction_status: json.status || "needs_review",
                paper_meta: json.validation_summary
                  ? { ...(d.paper_meta || {}), validation_summary: json.validation_summary }
                  : d.paper_meta
              }
            : d
        )
      );

      const vs = json.validation_summary;
      notify({
        tone: "success",
        title: "Extraction & auto-verification complete",
        description: vs
          ? `${vs.auto_verified_count}/${vs.total_questions} auto-verified • ${vs.topics_identified_count ?? vs.total_questions} topics tagged • ${vs.diagrams_cropped_count} diagrams cropped.`
          : json.extracted_chapters
            ? `Extracted ${json.extracted_chapters} chapters. Publish in Syllabus Taxonomy.`
            : `Matched ${json.matched_questions ?? 0} official CISCE marking schemes.`
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Extraction failed",
        description: err instanceof Error ? err.message : "Failed to extract PDF."
      });
    } finally {
      setExtractingId(null);
    }
  }

  async function handleQuickPublish(docId: string) {
    setPublishingId(docId);
    try {
      const res = await fetch(`/api/admin/documents/${docId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verify_all_solutions: false })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Publish failed");

      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, extraction_status: "published" } : d))
      );
      notify({
        tone: "success",
        title: "Paper published in one click!",
        description: `${json.question_count} questions (with auto-tagged topics, board-grade answers & cropped diagrams) are now live in Exam Centre & AI Tutor.`
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Publish failed",
        description: err instanceof Error ? err.message : "Could not publish paper."
      });
    } finally {
      setPublishingId(null);
    }
  }

  async function handleDelete(doc: DocumentRecord) {
    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/admin/documents/${doc.id}`, {
        method: "DELETE"
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");

      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      setConfirmDeleteId(null);
      notify({
        tone: "success",
        title: "PDF removed",
        description: `Deleted "${doc.title}" along with its extracted questions and stored diagrams.`
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete document."
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Official CISCE Online Download Portal (Progressive Disclosure) */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setPortalOpen((o) => !o)}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-white/60"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Globe className="h-4 w-4" />
            </span>
            Official CISCE Online Portal &amp; PDF Search ({subjectName})
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${
              portalOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="disclosure-content" data-open={portalOpen}>
          <div className="disclosure-inner">
            <div className="space-y-4 border-t border-slate-200/60 p-5 sm:p-6">
              <div className="flex flex-col gap-3 rounded-2xl bg-white/75 p-4 ring-1 ring-slate-200/70 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Step 1: Download official PDFs directly from CISCE
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Open the official CISCE website, download any {subjectName} board paper,
                    specimen paper, syllabus, or pupil performance PDF, then upload it below.
                  </p>
                </div>
                <a
                  href="https://cisce.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary shrink-0 px-4 py-2 text-xs"
                >
                  Open cisce.org
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl bg-white/70 p-3.5 ring-1 ring-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">
                    Specimen &amp; Board Papers
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    cisce.org → Examinations → ICSE Examination → Specimen Question Papers
                  </p>
                  <a
                    href={buildOfficialSearchUrl(`Specimen Question Paper ${examYear} filetype:pdf`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Search {subjectName} {examYear} Paper on cisce.org
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="rounded-2xl bg-white/70 p-3.5 ring-1 ring-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                    Official Syllabus
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    cisce.org → Examinations → ICSE Examination → Regulations &amp; Syllabuses
                  </p>
                  <a
                    href={buildOfficialSearchUrl(`Regulations Syllabus ${examYear} filetype:pdf`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Search {subjectName} {examYear} Syllabus on cisce.org
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="rounded-2xl bg-white/70 p-3.5 ring-1 ring-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    Official Marking Schemes
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    cisce.org → Examinations → ICSE Examination → Analysis of Pupil Performance
                  </p>
                  <a
                    href={buildOfficialSearchUrl(
                      `Analysis of Pupil Performance ${examYear} filetype:pdf`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Search {subjectName} Pupil Performance on cisce.org
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Manual / Downloaded PDF Upload Panel */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setUploadOpen((o) => !o)}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-white/60"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Plus className="h-4 w-4" />
            </span>
            Upload Official CISCE PDF (Any Subject — Manual or Downloaded)
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${
              uploadOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="disclosure-content" data-open={uploadOpen}>
          <div className="disclosure-inner">
            <form
              onSubmit={handleUpload}
              className="space-y-4 border-t border-slate-200/60 p-5 sm:p-6"
            >
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Subject
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="glass-input"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.cisce_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Document Type
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocType)}
                    className="glass-input"
                  >
                    <option value="syllabus">Official Syllabus</option>
                    <option value="board_paper">Board Paper (2023–2026)</option>
                    <option value="specimen_paper">2027 Specimen Paper</option>
                    <option value="pupil_performance">CISCE Pupil Performance Report</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Exam Year
                  </label>
                  <select
                    value={examYear}
                    onChange={(e) => setExamYear(Number(e.target.value))}
                    className="glass-input"
                  >
                    {[2027, 2026, 2025, 2024, 2023].map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Display Title (optional)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g., ICSE ${examYear} ${subjectName} Paper`}
                    className="glass-input"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-brand-300/80 bg-brand-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="file"
                  accept="application/pdf"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-brand-600 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-700"
                />

                <button type="submit" disabled={uploading || !file} className="btn-primary">
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileUp className="h-4 w-4" />
                  )}
                  Upload PDF
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Subject Filter + Stored Documents List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Stored Documents ({filteredDocuments.length})
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setFilterSubjectId("all")}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filterSubjectId === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white/80 text-slate-600 hover:bg-white"
              }`}
            >
              All
            </button>
            {subjects.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setFilterSubjectId(s.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  filterSubjectId === s.id
                    ? "bg-brand-600 text-white"
                    : "bg-white/80 text-slate-600 hover:bg-white"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        {filteredDocuments.length === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
            No PDFs uploaded for this subject yet. Select a subject above and upload an official
            CISCE PDF to get started.
          </div>
        ) : (
          filteredDocuments.map((doc) => {
            const isExtracting = extractingId === doc.id || doc.extraction_status === "extracting";
            const isPublishing = publishingId === doc.id;
            const isDeleting = deletingId === doc.id;
            const isConfirmingDelete = confirmDeleteId === doc.id;
            const vs = doc.paper_meta?.validation_summary;
            const isPaper = doc.doc_type === "board_paper" || doc.doc_type === "specimen_paper";
            const docSubjectName =
              doc.subject_name ?? subjectMap.get(doc.subject_id)?.name ?? "ICSE";

            return (
              <div
                key={doc.id}
                className="glass-card-interactive flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {docSubjectName}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                      {doc.exam_year}
                    </span>
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200/70">
                      {DOC_TYPE_LABELS[doc.doc_type]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        doc.extraction_status === "published"
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                          : doc.extraction_status === "failed"
                            ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                            : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                      }`}
                    >
                      {doc.extraction_status === "published" && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {doc.extraction_status === "failed" && <AlertCircle className="h-3 w-3" />}
                      {doc.extraction_status}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{doc.title}</h3>
                  {vs && (
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-slate-600">
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        {vs.auto_verified_count}/{vs.total_questions} auto-verified
                      </span>
                      {typeof vs.topics_identified_count === "number" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                          <Tag className="h-3 w-3" /> {vs.topics_identified_count} topics tagged
                        </span>
                      )}
                      {vs.needs_attention_count > 0 && (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                          {vs.needs_attention_count} flagged
                        </span>
                      )}
                      {vs.diagrams_cropped_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                          <ImageIcon className="h-3 w-3" /> {vs.diagrams_cropped_count} diagrams
                          cropped
                        </span>
                      )}
                    </div>
                  )}
                  {doc.extraction_error && (
                    <p className="mt-1 text-xs text-rose-600">{doc.extraction_error}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-1.5 ring-1 ring-rose-200">
                      <span className="text-xs font-semibold text-rose-800">Remove PDF?</span>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDelete(doc)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        Yes, Delete
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isExtracting}
                        onClick={() => handleExtract(doc.id)}
                        className="btn-secondary"
                      >
                        {isExtracting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                        )}
                        {isExtracting ? "Extracting..." : "Extract PDF"}
                      </button>

                      {isPaper && doc.extraction_status === "needs_review" && (
                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={() => handleQuickPublish(doc.id)}
                          className="btn-primary px-3.5 py-2 text-xs"
                        >
                          {isPublishing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Rocket className="h-3.5 w-3.5" />
                          )}
                          Approve &amp; Publish
                        </button>
                      )}

                      {doc.doc_type === "syllabus" ? (
                        <Link
                          href={`/admin/syllabus?subject=${encodeURIComponent(
                            subjectMap.get(doc.subject_id)?.slug ?? "physics"
                          )}`}
                          className="btn-dark px-3.5 py-2 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" /> Review Syllabus
                        </Link>
                      ) : isPaper ? (
                        <Link
                          href={`/admin/library/${doc.id}/review`}
                          className="btn-dark px-3.5 py-2 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" /> Review Workbench
                        </Link>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        title="Remove uploaded or published PDF"
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200/80 bg-white/80 px-2.5 py-2 text-xs font-semibold text-rose-600 transition hover:border-rose-300 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
