"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  FileText,
  Flame,
  Gauge,
  Loader2,
  Play,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { DIFFICULTY_META, type DifficultyLevel } from "@/lib/utils";
import type { Subject } from "@/types/database";

export interface SavedModelPaper {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_slug: string;
  title: string;
  subtitle: string;
  difficulty: DifficultyLevel;
  paper_mode: "official_compiled" | "ai_pattern_paper";
  content_origin: "official_cisce" | "ai_practice";
  total_marks: number;
  duration_mins: number;
  total_papers_analyzed: number;
  reference_blueprint_title: string;
  overall_competency_pct: number;
  sections_json: any[];
  created_at: string;
}

export function ModelPapersClient({
  subjects,
  activeSubjectId,
  initialPapers
}: {
  subjects: Subject[];
  activeSubjectId: string | null;
  initialPapers: SavedModelPaper[];
}) {
  const router = useRouter();
  const [papers, setPapers] = useState<SavedModelPaper[]>(initialPapers);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    activeSubjectId || subjects[0]?.id || ""
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("medium");
  const [paperMode, setPaperMode] = useState<"ai_pattern_paper" | "official_compiled">(
    "ai_pattern_paper"
  );
  const [generating, setGenerating] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [previewPaper, setPreviewPaper] = useState<SavedModelPaper | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeSubjectId) setSelectedSubjectId(activeSubjectId);
  }, [activeSubjectId]);

  useEffect(() => {
    setPapers(initialPapers);
  }, [initialPapers]);

  useEffect(() => {
    if (!previewPaper) return;
    const prev = document.title;
    document.title = previewPaper.title;
    return () => {
      document.title = prev;
    };
  }, [previewPaper]);

  async function handleGenerate() {
    if (!selectedSubjectId) {
      setError("Please select a subject first.");
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/exam-centre/model-papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_id: selectedSubjectId,
          difficulty,
          mode: paperMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate model paper");

      const sub = subjects.find((s) => s.id === selectedSubjectId);
      const mp = data.model_paper;
      const saved: SavedModelPaper = {
        id: mp.id,
        subject_id: mp.subject_id,
        subject_name: sub?.name || mp.subject_name,
        subject_slug: sub?.slug || "",
        title: mp.title,
        subtitle: mp.subtitle,
        difficulty: mp.difficulty,
        paper_mode: mp.mode,
        content_origin: mp.content_origin,
        total_marks: mp.total_marks,
        duration_mins: mp.duration_mins,
        total_papers_analyzed: mp.total_papers_analyzed,
        reference_blueprint_title: mp.reference_blueprint_title,
        overall_competency_pct: mp.overall_competency_pct,
        sections_json: mp.sections || [],
        created_at: mp.created_at || new Date().toISOString()
      };
      setPapers((prev) => [saved, ...prev]);
      setPreviewPaper(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleStartTimedTest(modelPaperId: string) {
    setStartingId(modelPaperId);
    setError(null);
    try {
      const res = await fetch("/api/exam-centre/tests/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_paper_id: modelPaperId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start timed test");
      router.push(`/exam-centre/tests/${data.attempt_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start test");
      setStartingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await fetch(`/api/exam-centre/model-papers?id=${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      setPapers((prev) => prev.filter((p) => p.id !== id));
      if (previewPaper?.id === id) setPreviewPaper(null);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-5">
      {/* Generator Control Panel */}
      <section className="glass-panel no-print rounded-3xl border-brand-200/80 bg-gradient-to-br from-indigo-50/80 via-white/90 to-sky-50/75 p-5 sm:p-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                Build &amp; Save a Full Model Paper
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Choose your subject, paper style, and difficulty level. Selecting{" "}
                <strong className="text-rose-700">Hard</strong> produces tough HOTS &amp;
                multi-step competency questions designed to challenge 95%+ preparation.
              </p>
            </div>

            {!activeSubjectId && subjects.length > 0 && (
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm outline-none focus:border-brand-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    Subject: {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Difficulty Selector Cards */}
          <div className="grid gap-3 sm:grid-cols-3">
            {(["easy", "medium", "hard"] as DifficultyLevel[]).map((level) => {
              const meta = DIFFICULTY_META[level];
              const selected = difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? level === "hard"
                        ? "border-rose-400 bg-rose-50/80 ring-2 ring-rose-300/60"
                        : level === "easy"
                          ? "border-emerald-400 bg-emerald-50/80 ring-2 ring-emerald-300/60"
                          : "border-brand-400 bg-brand-50/80 ring-2 ring-brand-300/60"
                      : "border-slate-200/80 bg-white/80 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      {level === "hard" ? (
                        <Flame className="h-3.5 w-3.5 text-rose-600" />
                      ) : (
                        <Gauge className="h-3.5 w-3.5 text-brand-600" />
                      )}
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    {meta.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Paper Mode + Generate Button */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl bg-white/90 p-1 ring-1 ring-slate-200">
              <button
                type="button"
                onClick={() => setPaperMode("ai_pattern_paper")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  paperMode === "ai_pattern_paper"
                    ? "bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                2027 AI Model Paper (AI Practice)
              </button>
              <button
                type="button"
                onClick={() => setPaperMode("official_compiled")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  paperMode === "official_compiled"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Official Past High-Yield Compiled
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="btn-primary text-xs"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating {DIFFICULTY_META[difficulty].shortLabel} Model Paper...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate &amp; Save {DIFFICULTY_META[difficulty].shortLabel} Paper
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/70">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Saved Model Papers Library */}
      <section className="no-print space-y-3">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
          Saved Model Papers ({papers.length})
        </h2>

        {papers.length === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center">
            <p className="text-sm font-bold text-slate-800">No model papers generated yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Pick a difficulty level above and generate your first 2027 Model Paper to practice or
              launch a Timed Test.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {papers.map((mp) => {
              const diffMeta = DIFFICULTY_META[mp.difficulty] || DIFFICULTY_META.medium;
              return (
                <div
                  key={mp.id}
                  className="glass-card-interactive flex flex-col justify-between rounded-3xl p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {mp.subject_name}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${diffMeta.badgeClass}`}
                        >
                          {diffMeta.shortLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(mp.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete saved model paper"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <h3 className="mt-3 text-sm font-extrabold text-slate-900">{mp.title}</h3>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {mp.total_marks} marks • {mp.duration_mins} mins •{" "}
                      {mp.content_origin === "official_cisce"
                        ? "Official Compiled"
                        : "AI practice — 2027 blueprint"}
                    </p>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-slate-200/60 pt-3">
                    <button
                      type="button"
                      onClick={() => handleStartTimedTest(mp.id)}
                      disabled={startingId === mp.id}
                      className="btn-primary flex-1 py-2 text-xs"
                    >
                      {startingId === mp.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      Start Timed Test
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPaper(mp)}
                      className="btn-secondary py-2 text-xs"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Printable Preview of Selected Model Paper */}
      {previewPaper && (
        <section className="printable-paper glass-card overflow-hidden rounded-3xl border-2 border-brand-200/80 bg-white/95 shadow-xl">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-5 py-3">
            <span className="text-xs font-bold text-slate-700">
              Previewing: {previewPaper.title}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStartTimedTest(previewPaper.id)}
                className="btn-primary py-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                Start Timed Test
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary py-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5 text-brand-600" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setPreviewPaper(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="border-b border-slate-200 px-6 py-5 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
                  (DIFFICULTY_META[previewPaper.difficulty] || DIFFICULTY_META.medium).badgeClass
                }`}
              >
                Difficulty: {(DIFFICULTY_META[previewPaper.difficulty] || DIFFICULTY_META.medium).label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                {previewPaper.content_origin === "official_cisce" ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Official CISCE Questions
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                    AI practice — pattern-based
                  </>
                )}
              </span>
            </div>
            <h3 className="mt-3 text-xl font-extrabold uppercase text-slate-900">
              {previewPaper.title}
            </h3>
            <p className="mt-1 text-xs text-slate-600">{previewPaper.subtitle}</p>
            <div className="mt-3 flex flex-wrap justify-between border-t border-slate-100 pt-2.5 text-xs font-bold text-slate-700">
              <span>Maximum Marks: {previewPaper.total_marks}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {previewPaper.duration_mins} mins
              </span>
              <span>Blueprint: {previewPaper.reference_blueprint_title}</span>
            </div>
          </div>

          <div className="space-y-6 p-6">
            {(previewPaper.sections_json || []).map((sec: any) => (
              <div key={sec.section} className="space-y-3">
                <div className="border-b border-slate-200 pb-1.5">
                  <div className="flex justify-between">
                    <h4 className="text-sm font-extrabold uppercase text-slate-900">
                      {sec.section}
                    </h4>
                    <span className="text-xs font-bold text-slate-600">
                      ({sec.section_marks_label || `${sec.offered_marks} Marks`})
                    </span>
                  </div>
                  <p className="text-xs italic text-slate-500">{sec.instructions}</p>
                </div>

                {sec.shared_passage && (
                  <div className="paper-question-card rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Reading Passage
                    </p>
                    {sec.shared_passage}
                  </div>
                )}

                {(sec.questions || []).map((q: any) => (
                  <div
                    key={q.id}
                    className="paper-question-card rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900">
                        Q{String(q.question_number || "").replace(/^q+/i, "")}.
                      </span>
                      <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                        [{q.marks}]
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm text-slate-900">
                      {q.question_text}
                    </p>
                    {Array.isArray(q.diagram_signed_urls) && q.diagram_signed_urls.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-3">
                        {q.diagram_signed_urls.map((url: string, dIdx: number) => (
                          <img
                            key={dIdx}
                            src={url}
                            alt={`Diagram for Q${q.question_number}`}
                            className="max-h-52 rounded-xl border border-slate-200 bg-white p-1.5 object-contain"
                          />
                        ))}
                      </div>
                    )}
                    {Array.isArray(q.options) && q.options.length > 0 && (
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt: string, idx: number) => (
                          <div
                            key={idx}
                            className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/70"
                          >
                            {opt}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
