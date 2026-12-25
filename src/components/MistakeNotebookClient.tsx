"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Map,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  X
} from "lucide-react";
import type { Subject } from "@/types/database";
import { speakText } from "@/components/TutorVoiceAssistant";

const STAGE_LABELS = ["Stage 1 (1d)", "Stage 2 (3d)", "Stage 3 (7d)", "Stage 4 (21d)", "Mastered"];

const REASON_PRESETS = [
  "Concept Gap",
  "Formula / SI Unit Slip",
  "Silly / Calculation Error",
  "Missing CISCE Keywords",
  "Diagram / Format Mistake",
  "Time Pressure"
];

export interface MistakeItem {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_slug: string;
  chapter_name: string;
  topic_name: string;
  question_number: string;
  question_text: string;
  student_answer: string;
  correct_answer: string;
  mistake_reason: string;
  marks_lost: number;
  review_stage: number;
  next_review_at: string;
  created_at: string;
}

export function MistakeNotebookClient({
  subjects,
  initialMistakes
}: {
  subjects: Subject[];
  initialMistakes: MistakeItem[];
}) {
  const [mistakes, setMistakes] = useState<MistakeItem[]>(initialMistakes);
  const [filterTab, setFilterTab] = useState<"due" | "active" | "mastered">("due");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [recallDrafts, setRecallDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Manual entry form
  const [newSubjectId, setNewSubjectId] = useState<string>(subjects[0]?.id || "");
  const [newChapter, setNewChapter] = useState("");
  const [newMarksLost, setNewMarksLost] = useState<number>(2);
  const [newQuestion, setNewQuestion] = useState("");
  const [newStudentAns, setNewStudentAns] = useState("");
  const [newCorrectAns, setNewCorrectAns] = useState("");
  const [newReason, setNewReason] = useState("Concept Gap");
  const [savingNew, setSavingNew] = useState(false);

  const nowMs = Date.now();
  const isDue = (m: MistakeItem) =>
    m.review_stage < 4 && new Date(m.next_review_at).getTime() <= nowMs;

  const dueCount = mistakes.filter(isDue).length;
  const activeCount = mistakes.filter((m) => m.review_stage < 4).length;
  const masteredCount = mistakes.filter((m) => m.review_stage >= 4).length;
  const totalMarksLost = useMemo(
    () =>
      mistakes
        .filter((m) => m.review_stage < 4)
        .reduce((sum, m) => sum + (Number(m.marks_lost) || 1), 0),
    [mistakes]
  );

  // Compute weakest subject / chapter hotspot
  const hotspot = useMemo(() => {
    const map: Record<string, { label: string; slug: string; marks: number; count: number }> = {};
    for (const m of mistakes) {
      if (m.review_stage >= 4) continue;
      const key = `${m.subject_id}::${m.chapter_name || "General"}`;
      if (!map[key]) {
        map[key] = {
          label: `${m.subject_name} — ${m.chapter_name || "General"}`,
          slug: m.subject_slug,
          marks: 0,
          count: 0
        };
      }
      map[key].marks += Number(m.marks_lost) || 1;
      map[key].count += 1;
    }
    const sorted = Object.values(map).sort((a, b) => b.marks - a.marks);
    return sorted[0] || null;
  }, [mistakes]);

  const filtered = mistakes.filter((m) => {
    if (subjectFilter !== "all" && m.subject_id !== subjectFilter) return false;
    if (filterTab === "due" && !isDue(m)) return false;
    if (filterTab === "active" && m.review_stage >= 4) return false;
    if (filterTab === "mastered" && m.review_stage < 4) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${m.subject_name} ${m.chapter_name} ${m.question_text} ${m.mistake_reason}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function handleReview(id: string, action: "advance" | "reset") {
    setBusyId(id);
    try {
      const res = await fetch("/api/extras/mistakes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action })
      });
      const data = await res.json();
      if (res.ok && data.mistake) {
        setMistakes((prev) => prev.map((m) => (m.id === id ? { ...m, ...data.mistake } : m)));
        setRecallDrafts((prev) => ({ ...prev, [id]: "" }));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/extras/mistakes?id=${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setMistakes((prev) => prev.filter((m) => m.id !== id));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddMistake(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubjectId || !newQuestion.trim()) return;
    setSavingNew(true);
    try {
      const res = await fetch("/api/extras/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_id: newSubjectId,
          chapter_name: newChapter.trim() || "General",
          marks_lost: newMarksLost,
          question_text: newQuestion.trim(),
          student_answer: newStudentAns.trim(),
          correct_answer: newCorrectAns.trim(),
          mistake_reason: newReason.trim() || "Concept Gap"
        })
      });
      const data = await res.json();
      if (res.ok && data.mistake) {
        const sub = subjects.find((s) => s.id === newSubjectId);
        setMistakes((prev) => [
          {
            ...data.mistake,
            subject_name: sub?.name || "Subject",
            subject_slug: sub?.slug || ""
          },
          ...prev
        ]);
        setNewChapter("");
        setNewQuestion("");
        setNewStudentAns("");
        setNewCorrectAns("");
        setNewReason("Concept Gap");
        setShowAdd(false);
        setFilterTab("active");
      }
    } finally {
      setSavingNew(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI Summary Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
            Due for Review Today
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{dueCount}</p>
          <p className="text-[11px] text-slate-500">1d → 3d → 7d → 21d spaced repetition</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
            Active Mistakes
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{activeCount}</p>
          <p className="text-[11px] text-slate-500">Auto-logged from Timed Tests + manual</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
            Recoverable Marks
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">+{totalMarksLost}m</p>
          <p className="text-[11px] text-slate-500">Marks lost on unmastered mistakes</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
            Mastered
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{masteredCount}</p>
          <p className="text-[11px] text-slate-500">Cleared all 4 retention checkpoints</p>
        </div>
      </div>

      {/* Top Mark-Leak Alert */}
      {hotspot && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50/90 px-4 py-3 ring-1 ring-amber-200/80">
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <Flame className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Biggest Mark Leak:</strong> {hotspot.label} ({hotspot.count} active mistake
              {hotspot.count === 1 ? "" : "s"}, {hotspot.marks} marks lost)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/extras/revision?subject=${encodeURIComponent(hotspot.slug)}`}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
            >
              <BookOpen className="h-3 w-3" /> 1-Page Sheet
            </Link>
            <Link
              href={`/extras/roadmap?subject=${encodeURIComponent(hotspot.slug)}`}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
            >
              <Map className="h-3 w-3" /> Open Roadmap
            </Link>
          </div>
        </div>
      )}

      {/* Filter, Search & Add Controls */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["due", `Due Today (${dueCount})`],
              ["active", `All Active (${activeCount})`],
              ["mastered", `Mastered (${masteredCount})`]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterTab(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filterTab === key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="glass-input w-auto py-1.5 text-xs font-semibold"
          >
            <option value="all">All {subjects.length} Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chapter or reason..."
              className="glass-input w-44 py-1.5 pl-8 text-xs sm:w-52"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="btn-primary py-2 text-xs"
        >
          {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showAdd ? "Close" : "Log Mistake Manually"}
        </button>
      </div>

      {/* Manual Log Mistake Form */}
      {showAdd && (
        <form onSubmit={handleAddMistake} className="glass-card space-y-3 rounded-3xl p-5">
          <h3 className="text-sm font-extrabold text-slate-900">Add a Mistake to Spaced Review</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={newSubjectId}
              onChange={(e) => setNewSubjectId(e.target.value)}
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
              value={newChapter}
              onChange={(e) => setNewChapter(e.target.value)}
              placeholder="Chapter name (e.g., Refraction, Organic Chemistry)"
              className="glass-input text-xs"
            />
            <select
              value={newMarksLost}
              onChange={(e) => setNewMarksLost(Number(e.target.value))}
              className="glass-input text-xs font-semibold"
            >
              <option value={1}>Marks Lost: 1 Mark</option>
              <option value={2}>Marks Lost: 2 Marks</option>
              <option value={3}>Marks Lost: 3 Marks</option>
              <option value={4}>Marks Lost: 4 Marks</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="Question you missed or found tricky..."
            className="glass-input text-xs"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <textarea
              rows={2}
              value={newStudentAns}
              onChange={(e) => setNewStudentAns(e.target.value)}
              placeholder="Your mistake / wrong attempt (optional)"
              className="glass-input text-xs"
            />
            <textarea
              rows={2}
              value={newCorrectAns}
              onChange={(e) => setNewCorrectAns(e.target.value)}
              placeholder="Correct ICSE board answer / formula"
              className="glass-input text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500">Why did you lose marks?</p>
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNewReason(preset)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    newReason === preset
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Or type your own custom reason..."
              className="glass-input text-xs"
            />
          </div>
          <button type="submit" disabled={savingNew} className="btn-primary text-xs">
            {savingNew ? "Saving..." : "Save to Mistake Notebook"}
          </button>
        </form>
      )}

      {/* Mistake List */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-8 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="mt-2 text-sm font-bold text-slate-900">
            {filterTab === "due"
              ? "Zero mistakes due today — you're all caught up!"
              : "No mistakes in this view yet."}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Missed or partial answers from Timed Tests auto-appear here, or click &ldquo;Log Mistake
            Manually&rdquo; above.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const revealed = Boolean(revealedIds[m.id]);
            const stageIdx = Math.min(4, Math.max(0, Number(m.review_stage) || 0));
            const dueNow = isDue(m);
            const isKannada = m.subject_name.toLowerCase().includes("kannada");
            return (
              <div key={m.id} className="glass-card rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-lg bg-brand-50 px-2.5 py-0.5 font-bold text-brand-700">
                      {m.subject_name}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      {m.chapter_name || "General"}
                    </span>
                    <span className="rounded-lg bg-rose-50 px-2 py-0.5 font-bold text-rose-700">
                      -{m.marks_lost || 1}m
                    </span>
                    <span
                      className={`rounded-lg px-2 py-0.5 font-bold ${
                        stageIdx >= 4
                          ? "bg-emerald-50 text-emerald-700"
                          : dueNow
                            ? "bg-rose-50 text-rose-700"
                            : "bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {STAGE_LABELS[stageIdx]}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {stageIdx >= 4
                        ? "Mastered"
                        : `Next: ${new Date(m.next_review_at).toLocaleDateString("en-IN")}`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        speakText(
                          revealed
                            ? `Question: ${m.question_text}. Correct answer: ${m.correct_answer}`
                            : m.question_text,
                          1.0,
                          isKannada
                        )
                      }
                      className="rounded-lg p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                      title="Listen aloud"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleDelete(m.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete mistake"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-wrap text-sm font-semibold text-slate-900">
                  {m.question_text}
                </p>

                {m.mistake_reason && (
                  <div className="flex items-start gap-1.5 rounded-xl bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Why missed:</strong> {m.mistake_reason}
                    </span>
                  </div>
                )}

                {/* Quick Active-Recall Practice Box before revealing */}
                {!revealed && stageIdx < 4 && (
                  <input
                    type="text"
                    value={recallDrafts[m.id] || ""}
                    onChange={(e) =>
                      setRecallDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    placeholder="Test yourself first: type your quick recall answer before revealing..."
                    className="glass-input text-xs"
                  />
                )}

                {revealed && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {m.student_answer && (
                      <div className="rounded-2xl bg-rose-50/70 p-3 text-xs text-rose-950 ring-1 ring-rose-200/70">
                        <p className="font-bold text-rose-800">Previous Mistake</p>
                        <p className="mt-1 whitespace-pre-wrap">{m.student_answer}</p>
                      </div>
                    )}
                    <div className="rounded-2xl bg-emerald-50/80 p-3 text-xs text-emerald-950 ring-1 ring-emerald-200/70">
                      <p className="font-bold text-emerald-800">Correct ICSE Board Answer</p>
                      <p className="mt-1 whitespace-pre-wrap">
                        {m.correct_answer || "Review your textbook / marking scheme for full steps."}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                    }
                    className="btn-secondary py-1.5 text-xs"
                  >
                    {revealed ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Hide Answer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Reveal Answer
                      </>
                    )}
                  </button>

                  {stageIdx < 4 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => handleReview(m.id, "reset")}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Still Shaky (Reset 1d)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => handleReview(m.id, "advance")}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Got It Right (Advance)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
