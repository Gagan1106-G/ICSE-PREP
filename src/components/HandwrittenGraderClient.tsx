"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Upload
} from "lucide-react";
import type { Subject } from "@/types/database";

export function HandwrittenGraderClient({
  subjects,
  initialSubmissions
}: {
  subjects: Subject[];
  initialSubmissions: any[];
}) {
  const [submissions, setSubmissions] = useState<any[]>(initialSubmissions);
  const [active, setActive] = useState<any | null>(initialSubmissions[0] || null);

  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id || "");
  const [chapterName, setChapterName] = useState<string>("");
  const [maxMarks, setMaxMarks] = useState<number>(3);
  const [questionText, setQuestionText] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedMistakeId, setLoggedMistakeId] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (f && f.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(f));
    } else {
      setPreviewUrl(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !subjectId) {
      setError("Please select a subject and upload a photo or PDF of your handwritten answer.");
      return;
    }
    setGrading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("subject_id", subjectId);
      fd.append("chapter_name", chapterName.trim() || "General");
      fd.append("max_marks", String(maxMarks));
      fd.append("question_text", questionText.trim());

      const res = await fetch("/api/extras/handwritten", {
        method: "POST",
        body: fd
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Grading failed");

      setActive(data.submission);
      setSubmissions((prev) => [data.submission, ...prev]);
      setFile(null);
      setPreviewUrl(null);
      setQuestionText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not grade answer sheet");
    } finally {
      setGrading(false);
    }
  }

  async function handleLogMistake(sub: any) {
    const fb = sub.feedback_json || {};
    const marksLost = Math.max(0.5, Number(sub.max_marks) - Number(sub.score_awarded));
    const res = await fetch("/api/extras/mistakes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_id: sub.subject_id,
        chapter_name: sub.chapter_name || "General",
        question_text: sub.question_text || `Handwritten answer (${sub.file_name})`,
        student_answer: sub.transcribed_text || "",
        correct_answer: fb.model_board_answer || "",
        mistake_reason:
          Array.isArray(fb.missing_points) && fb.missing_points.length > 0
            ? fb.missing_points.join("; ")
            : "Handwritten presentation / missing board steps",
        marks_lost: marksLost
      })
    });
    if (res.ok) {
      setLoggedMistakeId(sub.id);
    }
  }

  const fb = active?.feedback_json || {};

  return (
    <div className="space-y-6">
      {/* Upload & Grade Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Upload Handwritten Answer Sheet for CISCE Step-Wise Grading
            </h2>
            <p className="text-xs text-slate-600">
              Snap a clear photo of your notebook answer (JPG, PNG, WebP, or PDF). AI transcribes
              your handwriting and grades steps, SI units, diagrams, and CISCE keywords.
            </p>
          </div>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
            AI practice grading
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="glass-input text-xs font-semibold"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={chapterName}
            onChange={(e) => setChapterName(e.target.value)}
            placeholder="Chapter (e.g., Refraction, Quadratic Equations)"
            className="glass-input text-xs"
          />

          <select
            value={maxMarks}
            onChange={(e) => setMaxMarks(Number(e.target.value))}
            className="glass-input text-xs font-semibold"
          >
            <option value={2}>2 Marks Question</option>
            <option value={3}>3 Marks Question</option>
            <option value={4}>4 Marks Question</option>
            <option value={5}>5 Marks Question</option>
            <option value={10}>10 Marks Section / Letter</option>
            <option value={20}>20 Marks Composition / Essay</option>
          </select>
        </div>

        <input
          type="text"
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          placeholder="Optional: paste or type the exact question prompt for tighter marking accuracy..."
          className="glass-input text-xs"
        />

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/40 p-6 text-center transition hover:bg-brand-50/70">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Handwritten preview"
              className="max-h-48 rounded-xl border border-slate-200 object-contain shadow-sm"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
                <Camera className="h-5 w-5" />
              </span>
              <p className="text-xs font-bold text-slate-900">
                {file ? file.name : "Tap to take a photo or upload handwritten answer (JPG / PNG / PDF)"}
              </p>
              <p className="text-[11px] text-slate-500">Max 10 MB • Works with English &amp; Kannada handwriting</p>
            </div>
          )}
        </label>

        {error && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <button type="submit" disabled={grading || !file} className="btn-primary text-xs">
          {grading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Reading Handwriting &amp; Grading Steps...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" /> Grade Handwritten Answer Sheet
            </>
          )}
        </button>
      </form>

      {/* Graded Result Panel */}
      {active && (
        <section className="glass-card rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-lg bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                {active.subject_name} • {active.chapter_name}
              </span>
              <h3 className="mt-1.5 text-lg font-extrabold text-slate-900">
                Score Awarded: {active.score_awarded} / {active.max_marks} ({active.percentage}%)
              </h3>
              <p className="text-[11px] text-slate-500">
                File: {active.file_name} • Graded{" "}
                {new Date(active.created_at).toLocaleDateString("en-IN")} (AI practice)
              </p>
            </div>

            {Number(active.score_awarded) < Number(active.max_marks) && (
              <button
                type="button"
                disabled={loggedMistakeId === active.id}
                onClick={() => handleLogMistake(active)}
                className="btn-secondary text-xs"
              >
                <BookMarked className="h-3.5 w-3.5" />
                {loggedMistakeId === active.id
                  ? "Saved to Mistake Notebook!"
                  : "Log Missed Points to Mistake Notebook"}
              </button>
            )}
          </div>

          {/* OCR Transcription */}
          <div className="rounded-2xl bg-slate-50/90 p-4 ring-1 ring-slate-200/80">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              <FileText className="h-3.5 w-3.5 text-brand-600" /> Transcribed Handwriting (OCR)
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
              {active.transcribed_text}
            </p>
          </div>

          {/* Step-Wise Marks Breakdown */}
          {Array.isArray(fb.step_breakdown) && fb.step_breakdown.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                CISCE Step-Wise Marks Breakdown
              </p>
              <div className="space-y-2">
                {fb.step_breakdown.map((st: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 rounded-2xl bg-white p-3 text-xs ring-1 ring-slate-200/80"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{st.step}</p>
                      <p className="mt-0.5 text-slate-600">{st.comment}</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-1 font-extrabold text-brand-800">
                      {st.awarded} / {st.max}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strengths & Missing Points */}
          <div className="grid gap-3 md:grid-cols-2">
            {Array.isArray(fb.strengths) && fb.strengths.length > 0 && (
              <div className="rounded-2xl bg-emerald-50/80 p-4 text-xs text-emerald-950 ring-1 ring-emerald-200">
                <p className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> What You Nailed
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {fb.strengths.map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(fb.missing_points) && fb.missing_points.length > 0 && (
              <div className="rounded-2xl bg-amber-50/85 p-4 text-xs text-amber-950 ring-1 ring-amber-200">
                <p className="flex items-center gap-1.5 font-extrabold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" /> Missing Board Keywords / Steps
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {fb.missing_points.map((m: string, i: number) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Presentation Tips + Model Answer */}
          {Array.isArray(fb.presentation_tips) && fb.presentation_tips.length > 0 && (
            <div className="rounded-2xl bg-indigo-50/75 p-4 text-xs text-indigo-950 ring-1 ring-indigo-200/80">
              <p className="flex items-center gap-1.5 font-extrabold text-indigo-900">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" /> Board Presentation Tips
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {fb.presentation_tips.map((t: string, i: number) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}

          {fb.model_board_answer && (
            <div className="rounded-2xl bg-white p-4 text-xs text-slate-800 ring-1 ring-slate-200">
              <p className="font-extrabold text-slate-900">Full-Marks ICSE Model Answer</p>
              <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{fb.model_board_answer}</p>
            </div>
          )}
        </section>
      )}

      {/* Past Submissions Strip */}
      {submissions.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Recent Handwritten Submissions ({submissions.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {submissions.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setActive(sub)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active?.id === sub.id
                    ? "bg-slate-900 text-white"
                    : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                }`}
              >
                {sub.subject_name}: {sub.chapter_name} ({sub.score_awarded}/{sub.max_marks})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
