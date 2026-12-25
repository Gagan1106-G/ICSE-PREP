"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
  Volume2
} from "lucide-react";
import type { Subject } from "@/types/database";
import { speakText } from "@/components/TutorVoiceAssistant";

function RevisionSheetContent({
  sheet,
  showAnswers
}: {
  sheet: any;
  showAnswers: boolean;
}) {
  const data = sheet?.sheet_json || {};
  return (
    <div className="p-6 space-y-5">
      <header className="border-b border-slate-200 pb-3.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-brand-700">
          ICSE Class 10 • {sheet.subject_name} • One-Page Revision Cheat-Sheet (AI practice)
        </p>
        <h3 className="mt-1 text-xl font-extrabold text-slate-900">{sheet.chapter_name}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{data.core_summary}</p>

        {Array.isArray(data.high_yield_subtopics) && data.high_yield_subtopics.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Must-Revise Subtopics:
            </span>
            {data.high_yield_subtopics.map((st: string, i: number) => (
              <span
                key={i}
                className="rounded-lg bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-brand-200/70"
              >
                {st}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
            <BookOpen className="h-3.5 w-3.5 text-brand-600" /> Key Formulas, Laws &amp; Rules
          </h4>
          <div className="space-y-2">
            {(data.key_formulas_or_rules || []).map((item: any, idx: number) => (
              <div
                key={idx}
                className="paper-question-card rounded-xl bg-slate-50/90 p-3 ring-1 ring-slate-200/80"
              >
                <p className="text-xs font-bold text-slate-900">{item.label}</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-brand-700">
                  {item.expression}
                </p>
                {item.note && <p className="mt-0.5 text-[11px] text-slate-600">{item.note}</p>}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Board Definitions &amp;
            Examiner Keywords
          </h4>
          <div className="space-y-2">
            {(data.must_know_definitions || []).map((def: any, idx: number) => (
              <div
                key={idx}
                className="paper-question-card rounded-xl bg-emerald-50/40 p-3 ring-1 ring-emerald-200/70"
              >
                <p className="text-xs font-extrabold text-emerald-950">{def.term}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{def.definition}</p>
                {Array.isArray(def.keywords) && def.keywords.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {def.keywords.map((kw: string, kIdx: number) => (
                      <span
                        key={kIdx}
                        className="rounded-md bg-emerald-100/90 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900"
                      >
                        ✓ {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {Array.isArray(data.marks_wise_checklist) && data.marks_wise_checklist.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
            <Award className="h-3.5 w-3.5 text-violet-600" /> Marks-Wise Board Blueprint (1M • 2M •
            3M • 4M)
          </h4>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {data.marks_wise_checklist.map((item: any, idx: number) => (
              <div
                key={idx}
                className="paper-question-card rounded-xl bg-violet-50/50 p-3 text-xs ring-1 ring-violet-200/70"
              >
                <span className="inline-block rounded-md bg-violet-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {item.marks}
                </span>
                <p className="mt-1.5 font-bold text-slate-900">{item.question}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                  <strong className="text-violet-900">Key:</strong> {item.answer_key}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-amber-50/80 p-4 ring-1 ring-amber-200/80">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> CISCE Examiner Traps to Avoid
          </h4>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-950">
            {(data.examiner_traps || []).map((trap: string, idx: number) => (
              <li key={idx}>{trap}</li>
            ))}
          </ul>
        </div>

        {Array.isArray(data.memory_hacks) && data.memory_hacks.length > 0 && (
          <div className="rounded-2xl bg-indigo-50/80 p-4 ring-1 ring-indigo-200/80">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-900">
              <Lightbulb className="h-3.5 w-3.5 text-indigo-600" /> Memory Hacks &amp; Diagram
              Checklist
            </h4>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-indigo-950">
              {data.memory_hacks.map((hack: string, idx: number) => (
                <li key={idx}>{hack}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
          Rapid-Fire Last-Night Self-Test (1 Mark Each)
        </h4>
        <div className="grid gap-2 sm:grid-cols-2">
          {(data.rapid_fire_checks || []).map((rf: any, idx: number) => (
            <div
              key={idx}
              className="paper-question-card rounded-xl bg-slate-50/90 p-3 text-xs ring-1 ring-slate-200/80"
            >
              <p className="font-semibold text-slate-900">
                {idx + 1}. {rf.q}
              </p>
              {showAnswers && (
                <p className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-900">
                  Ans: {rf.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RevisionSheetsClient({
  subjects,
  chaptersBySubject,
  initialSheets,
  defaultSubjectId
}: {
  subjects: Subject[];
  chaptersBySubject: Record<string, string[]>;
  initialSheets: any[];
  defaultSubjectId?: string;
}) {
  const [sheets, setSheets] = useState<any[]>(initialSheets);
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId || subjects[0]?.id || "");
  const [chapterInput, setChapterInput] = useState<string>("");
  const [activeSheet, setActiveSheet] = useState<any | null>(initialSheets[0] || null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [printPackMode, setPrintPackMode] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const knownChapters = chaptersBySubject[subjectId] || [];
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const subjectSheets = sheets.filter(
    (s) => s.subject_id === subjectId || s.subject_name === selectedSubject?.name
  );

  async function handleGenerate(targetChapter?: string, force = false) {
    const ch = (targetChapter || chapterInput).trim();
    if (!subjectId || !ch) {
      setError("Select or type a chapter name first.");
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/extras/revision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_id: subjectId,
          chapter_name: ch,
          force
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate revision sheet");
      setActiveSheet(data.sheet);
      setSheets((prev) => [data.sheet, ...prev.filter((s) => s.id !== data.sheet.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build revision sheet");
    } finally {
      setGenerating(false);
    }
  }

  function handlePrintSubjectPack() {
    if (subjectSheets.length === 0) return;
    setPrintPackMode(true);
    const cleanup = () => {
      setPrintPackMode(false);
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(() => {
      window.print();
    }, 120);
  }

  const data = activeSheet?.sheet_json || {};
  const isKannada = String(activeSheet?.subject_name || "").toLowerCase().includes("kannada");

  function handleSpeakSheet() {
    if (!activeSheet) return;
    const parts = [
      `${activeSheet.subject_name} revision sheet for ${activeSheet.chapter_name}.`,
      data.core_summary || "",
      ...(data.key_formulas_or_rules || []).map((f: any) => `${f.label}: ${f.expression}.`),
      ...(data.examiner_traps || []).slice(0, 3).map((t: string) => `Examiner trap: ${t}`)
    ].filter(Boolean);
    speakText(parts.join(" "), 1.0, isKannada);
  }

  return (
    <div className="space-y-6">
      {/* Selector & Generator */}
      <section className="no-print glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Board-Grade One-Page Printable Revision Sheets
            </h2>
            <p className="text-xs text-slate-600">
              Generate a high-density exam cheat-sheet with High-Yield Subtopics, Formulas/Rules,
              CISCE Underlined Keywords, 1M–4M Expected Board Drills, Memory Hacks &amp; Examiner
              Traps.
            </p>
          </div>

          {subjectSheets.length > 1 && (
            <button
              type="button"
              onClick={handlePrintSubjectPack}
              className="btn-secondary py-1.5 text-xs"
              title="Print all saved sheets for this subject in one combined PDF pack"
            >
              <Layers className="h-3.5 w-3.5 text-brand-600" />
              Print {selectedSubject?.name} Pack ({subjectSheets.length})
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterInput("");
            }}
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
            list="known-chapters-list"
            value={chapterInput}
            onChange={(e) => setChapterInput(e.target.value)}
            placeholder={
              knownChapters.length > 0
                ? `Pick or type chapter (e.g. ${knownChapters[0]})`
                : "Type any chapter name..."
            }
            className="glass-input text-xs"
          />
          <datalist id="known-chapters-list">
            {knownChapters.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate()}
            className="btn-primary text-xs"
          >
            {generating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating Sheet...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Generate 1-Page Sheet
              </>
            )}
          </button>
        </div>

        {knownChapters.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {knownChapters.slice(0, 14).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => {
                  setChapterInput(ch);
                  handleGenerate(ch);
                }}
                className="rounded-lg bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50 hover:text-brand-700"
              >
                {ch}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}
      </section>

      {/* Saved Sheets Quick Strip */}
      {sheets.length > 0 && (
        <div className="no-print flex flex-wrap gap-2">
          {sheets.map((sh) => (
            <button
              key={sh.id}
              type="button"
              onClick={() => setActiveSheet(sh)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeSheet?.id === sh.id
                  ? "bg-slate-900 text-white"
                  : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
              }`}
            >
              {sh.subject_name}: {sh.chapter_name}
            </button>
          ))}
        </div>
      )}

      {/* Printable Subject Pack (when Print Subject Pack is triggered) */}
      {printPackMode ? (
        <div className="space-y-6">
          {subjectSheets.map((sh, idx) => (
            <article
              key={sh.id}
              className={`printable-paper glass-card overflow-hidden rounded-3xl border-2 border-brand-200/80 bg-white/95 shadow-xl ${
                idx < subjectSheets.length - 1 ? "print-page-break" : ""
              }`}
            >
              <RevisionSheetContent sheet={sh} showAnswers={showAnswers} />
            </article>
          ))}
        </div>
      ) : (
        /* Single Printable One-Page Sheet */
        activeSheet && (
          <article className="printable-paper glass-card overflow-hidden rounded-3xl border-2 border-brand-200/80 bg-white/95 shadow-xl">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-5 py-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                <Sparkles className="h-3 w-3" /> AI practice — grounded in{" "}
                {data.grounded_question_count || 0} uploaded board Qs
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakSheet}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnswers((v) => !v)}
                  className="btn-secondary py-1.5 text-xs"
                >
                  {showAnswers ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showAnswers ? "Hide Answers" : "Show Answers"}
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerate(activeSheet.chapter_name, true)}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-primary py-1.5 text-xs"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Sheet
                </button>
              </div>
            </div>

            <RevisionSheetContent sheet={activeSheet} showAnswers={showAnswers} />
          </article>
        )
      )}
    </div>
  );
}
