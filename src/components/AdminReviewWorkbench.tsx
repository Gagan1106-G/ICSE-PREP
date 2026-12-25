"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ImagePlus,
  Loader2,
  Rocket,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2
} from "lucide-react";
import { SolutionOriginBadge } from "@/components/ProvenanceBadge";
import { useToast } from "@/components/ToastProvider";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";
import type {
  ChapterRecord,
  DocumentRecord,
  QuestionRecord,
  QuestionType,
  TopicRecord
} from "@/types/database";

function getDiagramUrl(relPath: string): string {
  const encoded = relPath
    .split("/")
    .map((s) => encodeURIComponent(s))
    .join("/");
  return `/api/files/question-diagrams/${encoded}`;
}

export function AdminReviewWorkbench({
  document,
  initialQuestions,
  chapters,
  topics
}: {
  document: DocumentRecord;
  initialQuestions: QuestionRecord[];
  chapters: ChapterRecord[];
  topics: TopicRecord[];
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [questions, setQuestions] = useState<QuestionRecord[]>(initialQuestions);
  const [filterMode, setFilterMode] = useState<"flagged" | "all">(() =>
    initialQuestions.some((q) => (q.validation_flags?.length ?? 0) > 0) ? "flagged" : "all"
  );
  const [expandedId, setExpandedId] = useState<string | null>(initialQuestions[0]?.id ?? null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/documents/${document.id}/pdf-url`)
      .then((r) => r.json())
      .then((d) => {
        if (d.url) setPdfUrl(d.url);
      })
      .catch(() => {});
  }, [document.id]);

  const flaggedQuestions = useMemo(
    () => questions.filter((q) => (q.validation_flags?.length ?? 0) > 0),
    [questions]
  );

  const visibleQuestions = filterMode === "flagged" ? flaggedQuestions : questions;
  const autoVerifiedCount = questions.length - flaggedQuestions.length;

  function updateLocal(id: string, patch: Partial<QuestionRecord>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  async function saveQuestion(q: QuestionRecord) {
    setSavingId(q.id);
    try {
      const res = await fetch(`/api/admin/questions/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: q.section,
          question_number: q.question_number,
          chapter_id: q.chapter_id,
          topic_id: q.topic_id,
          marks: Number(q.marks),
          question_type: q.question_type,
          is_competency_based: q.is_competency_based,
          question_text: q.question_text,
          correct_answer: q.correct_answer,
          marking_scheme_steps: q.marking_scheme_steps,
          solution_origin: q.solution_origin,
          examiner_comments: q.examiner_comments
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      updateLocal(q.id, json.question);
      notify({ tone: "success", title: `Saved Q${q.question_number}` });
    } catch (err) {
      notify({
        tone: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save question."
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleDraftAiSolution(qId: string) {
    setDraftingId(qId);
    try {
      const res = await fetch(`/api/admin/questions/${qId}/draft-solution`, {
        method: "POST"
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Drafting failed");
      updateLocal(qId, json.question);
      notify({
        tone: "warning",
        title: "AI practice solution refreshed",
        description: "Flagged as unverified until you click Mark Verified."
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Drafting failed",
        description: err instanceof Error ? err.message : "Could not draft solution."
      });
    } finally {
      setDraftingId(null);
    }
  }

  async function handleDiagramUpload(qId: string, file: File | null) {
    if (!file) return;
    setSavingId(qId);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/admin/questions/${qId}/diagram`, {
        method: "POST",
        body: fd
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Diagram upload failed");
      updateLocal(qId, json.question);
      notify({ tone: "success", title: "Diagram attached" });
    } catch (err) {
      notify({
        tone: "error",
        title: "Diagram upload failed",
        description: err instanceof Error ? err.message : "Upload error."
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete(qId: string) {
    const res = await fetch(`/api/admin/questions/${qId}`, { method: "DELETE" });
    if (res.ok) {
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
      notify({ tone: "info", title: "Draft question removed" });
    }
  }

  async function handlePublishPaper(verifyAllSolutions: boolean) {
    setPublishing(true);
    try {
      const res = await fetch(`/api/admin/documents/${document.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verify_all_solutions: verifyAllSolutions })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Publish failed");
      notify({
        tone: "success",
        title: "Paper published to students!",
        description: `${json.question_count} questions are now live in Exam Centre${
          verifyAllSolutions ? " (all solutions marked Admin Verified)" : ""
        }.`
      });
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Publish failed",
        description: err instanceof Error ? err.message : "Could not publish."
      });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Auto-Verification Summary & One-Click Publish Bar */}
      <div className="glass-panel flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">{document.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {autoVerifiedCount} / {questions.length} auto-verified
            </span>
            {flaggedQuestions.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" />
                {flaggedQuestions.length} need attention
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={publishing || questions.length === 0}
            onClick={() => handlePublishPaper(false)}
            className="btn-primary text-xs"
          >
            {publishing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Rocket className="h-4 w-4" />
            )}
            Approve &amp; Publish Paper
          </button>
          <button
            type="button"
            disabled={publishing || questions.length === 0}
            onClick={() => handlePublishPaper(true)}
            className="btn-secondary"
            title="Publish and mark all AI practice answers as Admin Verified"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
            Publish + Verify All Answers
          </button>
        </div>
      </div>

      {/* Exception-Only Toggle & Quick-Jump Pills */}
      {questions.length > 0 && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode("flagged")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === "flagged"
                  ? "bg-amber-500 text-white shadow-sm"
                  : "bg-white/80 text-slate-600 hover:bg-white"
              }`}
            >
              Needs Attention ({flaggedQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === "all"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white/80 text-slate-600 hover:bg-white"
              }`}
            >
              All Questions ({questions.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {visibleQuestions.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setExpandedId(q.id)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  expandedId === q.id
                    ? "bg-brand-600 text-white shadow-sm"
                    : (q.validation_flags?.length ?? 0) > 0
                      ? "bg-amber-50 text-amber-800 ring-1 ring-amber-300"
                      : "bg-white/80 text-slate-700 ring-1 ring-slate-200/70"
                }`}
              >
                Q{q.question_number}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Split-Screen Live PDF Viewer + Question Editor */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="glass-panel sticky top-20 overflow-hidden rounded-3xl">
            <div className="border-b border-slate-200/70 bg-white/70 px-4 py-2.5 text-xs font-bold text-slate-700">
              Original Official PDF (Live Preview)
            </div>
            {pdfUrl ? (
              <iframe
                src={pdfUrl}
                title={document.title}
                className="h-[72vh] w-full bg-slate-100"
              />
            ) : (
              <div className="flex h-[50vh] items-center justify-center text-xs text-slate-400">
                Loading PDF preview...
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-7">
          {visibleQuestions.length === 0 ? (
            <div className="glass-card rounded-3xl p-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <h2 className="mt-3 text-base font-bold text-slate-900">
                Zero flagged exceptions!
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                All {questions.length} questions passed automatic validation. You can click{" "}
                <strong>Approve &amp; Publish Paper</strong> above right away, or switch to{" "}
                <strong>All Questions</strong> to spot-check.
              </p>
            </div>
          ) : (
            visibleQuestions.map((q) => {
              const isOpen = expandedId === q.id;
              const chapterTopics = topics.filter((t) => t.chapter_id === q.chapter_id);
              const flags = q.validation_flags ?? [];

              return (
                <div key={q.id} className="glass-card rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : q.id)}
                    className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-white/60"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                        Q{q.question_number}
                      </span>
                      <span className="truncate text-xs font-medium text-slate-700">
                        {q.question_text}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {flags.length > 0 ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {flags.length} flag{flags.length > 1 ? "s" : ""}
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Auto-verified
                        </span>
                      )}
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  <div className="disclosure-content" data-open={isOpen}>
                    <div className="disclosure-inner">
                      <div className="space-y-3 border-t border-slate-200/60 p-4">
                        {flags.length > 0 && (
                          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                            <strong className="block font-semibold">Needs attention:</strong>
                            <ul className="mt-1 list-disc pl-4 space-y-0.5">
                              {flags.map((f, i) => (
                                <li key={i}>{f}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              value={q.question_number}
                              onChange={(e) =>
                                updateLocal(q.id, { question_number: e.target.value })
                              }
                              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                            />
                            <input
                              value={q.section}
                              onChange={(e) => updateLocal(q.id, { section: e.target.value })}
                              className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                            />
                            <input
                              type="number"
                              step="0.5"
                              min="0.5"
                              value={q.marks}
                              onChange={(e) =>
                                updateLocal(q.id, { marks: Number(e.target.value) })
                              }
                              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                            />
                            <span className="text-[11px] text-slate-500">marks</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDelete(q.id)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            title="Delete extracted question"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <textarea
                          rows={3}
                          value={q.question_text}
                          onChange={(e) => updateLocal(q.id, { question_text: e.target.value })}
                          className="glass-input text-xs leading-relaxed"
                        />

                        {/* Auto-Cropped Diagram Preview */}
                        {q.diagram_paths && q.diagram_paths.length > 0 && (
                          <div className="rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200/70">
                            <p className="mb-2 text-[11px] font-bold text-slate-500">
                              Auto-Cropped Official Diagram Preview
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {q.diagram_paths.map((p, idx) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  key={idx}
                                  src={getDiagramUrl(p)}
                                  alt={`Cropped diagram for Q${q.question_number}`}
                                  className="max-h-44 rounded-xl border border-slate-200 bg-white p-1"
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid gap-2 sm:grid-cols-2">
                          <select
                            value={q.chapter_id ?? ""}
                            onChange={(e) =>
                              updateLocal(q.id, {
                                chapter_id: e.target.value || null,
                                topic_id: null
                              })
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <option value="">-- Select Chapter --</option>
                            {chapters.map((c) => (
                              <option key={c.id} value={c.id}>
                                Ch {c.chapter_number}: {c.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={q.topic_id ?? ""}
                            onChange={(e) =>
                              updateLocal(q.id, { topic_id: e.target.value || null })
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <option value="">-- Select Topic --</option>
                            {chapterTopics.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={q.question_type}
                            onChange={(e) =>
                              updateLocal(q.id, {
                                question_type: e.target.value as QuestionType
                              })
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>

                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                            <input
                              type="checkbox"
                              checked={q.is_competency_based}
                              onChange={(e) =>
                                updateLocal(q.id, { is_competency_based: e.target.checked })
                              }
                            />
                            Competency-based question
                          </label>
                        </div>

                        <div className="space-y-2 rounded-2xl bg-white/75 p-3.5 ring-1 ring-slate-200/70">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <SolutionOriginBadge origin={q.solution_origin} />
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={draftingId === q.id}
                                onClick={() => handleDraftAiSolution(q.id)}
                                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-200 disabled:opacity-50"
                              >
                                {draftingId === q.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3 w-3" />
                                )}
                                Regenerate AI Answer
                              </button>

                              {q.solution_origin === "ai_unverified" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    saveQuestion({ ...q, solution_origin: "admin_verified" })
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-brand-700"
                                >
                                  <ShieldCheck className="h-3 w-3" /> Mark Verified
                                </button>
                              )}
                            </div>
                          </div>

                          {q.correct_answer && (
                            <p className="text-xs text-slate-700">
                              <strong>Answer:</strong> {q.correct_answer}
                            </p>
                          )}
                          {q.marking_scheme_steps?.length > 0 && (
                            <ul className="space-y-1 text-[11px] text-slate-600">
                              {q.marking_scheme_steps.map((s, idx) => (
                                <li key={idx}>
                                  Step {s.step || idx + 1} (+{s.marks}): {s.expected_point}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="btn-secondary cursor-pointer">
                            <ImagePlus className="h-3.5 w-3.5" />
                            Replace / Add Diagram ({q.diagram_paths?.length ?? 0})
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleDiagramUpload(q.id, e.target.files?.[0] ?? null)
                              }
                            />
                          </label>

                          <button
                            type="button"
                            disabled={savingId === q.id}
                            onClick={() => saveQuestion(q)}
                            className="btn-dark px-3.5 py-2 text-xs"
                          >
                            {savingId === q.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            Save Changes
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
