"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2
} from "lucide-react";
import { speakText } from "@/components/TutorVoiceAssistant";

interface FlashcardItem {
  id: number;
  marks_value?: number;
  marks_tag: string;
  question_type?: string;
  front: string;
  back: string;
  marking_points?: string[];
  memory_clue: string;
}

function getCardMarksValue(c: FlashcardItem): number {
  if (typeof c.marks_value === "number" && c.marks_value >= 1 && c.marks_value <= 4) {
    return c.marks_value;
  }
  const m = String(c.marks_tag || "").match(/([1-4])/);
  return m ? Number(m[1]) : 2;
}

function getMarksBadgeClass(mv: number): string {
  if (mv === 1) return "bg-sky-100 text-sky-800 ring-1 ring-sky-200";
  if (mv === 2) return "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200";
  if (mv === 3) return "bg-violet-100 text-violet-800 ring-1 ring-violet-200";
  return "bg-rose-100 text-rose-800 ring-1 ring-rose-200";
}

export function TopicFlashcardsPanel({
  topicId,
  subjectName,
  topicName
}: {
  topicId: string;
  subjectName: string;
  topicName: string;
}) {
  const isKannada = subjectName.toLowerCase().includes("kannada");
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [marksFilter, setMarksFilter] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knownIds, setKnownIds] = useState<Record<number, "known" | "review">>({});

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/tutor/flashcards?topicId=${encodeURIComponent(topicId)}`);
        const data = await res.json();
        if (active && res.ok && Array.isArray(data.cards)) {
          setCards(data.cards);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [topicId]);

  const filteredCards = useMemo(() => {
    if (marksFilter === 0) return cards;
    return cards.filter((c) => getCardMarksValue(c) === marksFilter);
  }, [cards, marksFilter]);

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [marksFilter]);

  async function generateCards(force = false) {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/tutor/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, force })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate flashcards");
      setCards(Array.isArray(data.cards) ? data.cards : []);
      setMarksFilter(0);
      setIndex(0);
      setFlipped(false);
      setKnownIds({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate flashcards");
    } finally {
      setGenerating(false);
    }
  }

  function handleShuffle() {
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5));
    setIndex(0);
    setFlipped(false);
  }

  const current = filteredCards[index];
  const currentMarks = current ? getCardMarksValue(current) : 2;
  const knownCount = Object.values(knownIds).filter((v) => v === "known").length;
  const reviewCount = Object.values(knownIds).filter((v) => v === "review").length;

  const markCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const c of cards) {
      const mv = getCardMarksValue(c);
      counts[mv] = (counts[mv] || 0) + 1;
    }
    return counts;
  }, [cards]);

  function markCard(status: "known" | "review") {
    if (!current) return;
    setKnownIds((prev) => ({ ...prev, [current.id]: status }));
    if (index < filteredCards.length - 1) {
      setIndex((i) => i + 1);
      setFlipped(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Marks-Wise ICSE Flashcards (1M • 2M • 3M • 4M)
            </h3>
            <p className="text-[11px] text-slate-500">
              Board-style Q&amp;A cards for {topicName} with exact CISCE step-wise marking points.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cards.length > 0 && (
            <>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                Known: {knownCount}/{cards.length}
              </span>
              {reviewCount > 0 && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                  Review Again: {reviewCount}
                </span>
              )}
              <button
                type="button"
                onClick={handleShuffle}
                className="btn-secondary py-1.5 text-xs"
              >
                <Shuffle className="h-3.5 w-3.5" /> Shuffle
              </button>
            </>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={() => generateCards(cards.length > 0)}
            className="btn-primary py-1.5 text-xs"
          >
            {generating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building 1M–4M Deck...
              </>
            ) : cards.length > 0 ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" /> Regenerate 1M–4M Deck
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Generate 12 Marks-Wise Flashcards
              </>
            )}
          </button>
        </div>
      </div>

      {/* Marks-Wise Filter Pills */}
      {cards.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              [0, `All Marks (${cards.length})`],
              [1, `1 Mark (${markCounts[1] || 0})`],
              [2, `2 Marks (${markCounts[2] || 0})`],
              [3, `3 Marks (${markCounts[3] || 0})`],
              [4, `4 Marks (${markCounts[4] || 0})`]
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setMarksFilter(val)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                marksFilter === val
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white/85 text-slate-600 ring-1 ring-slate-200 hover:bg-white hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading flashcards...
        </div>
      ) : cards.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
          <Layers className="mx-auto h-8 w-8 text-amber-500" />
          <p className="mt-2 text-sm font-bold text-slate-900">
            No marks-wise flashcards generated for {topicName} yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click <strong>Generate 12 Marks-Wise Flashcards</strong> to build 1-Mark, 2-Mark,
            3-Mark, and 4-Mark ICSE flip cards tailored to {subjectName}.
          </p>
        </div>
      ) : !current ? (
        <div className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-slate-600">
          No cards in this mark filter yet. Click <strong>Regenerate 1M–4M Deck</strong> to refresh
          this topic with the upgraded 12-card marks-wise format.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Interactive Flip Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className={`cursor-pointer select-none rounded-3xl border-2 p-6 shadow-md transition-all min-h-[260px] flex flex-col justify-between ${
              flipped
                ? "border-emerald-300 bg-gradient-to-br from-emerald-50/90 to-white"
                : "border-brand-200 bg-gradient-to-br from-white to-indigo-50/60 hover:border-brand-300"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    flipped ? "bg-emerald-100 text-emerald-800" : "bg-brand-100 text-brand-800"
                  }`}
                >
                  {flipped ? "ICSE Board Answer" : "Question / Prompt"} • Card {index + 1} /{" "}
                  {filteredCards.length}
                </span>
                {current.question_type && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    {current.question_type}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${getMarksBadgeClass(
                    currentMarks
                  )}`}
                >
                  {current.marks_tag || `${currentMarks} Marks`}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const textToRead = flipped
                      ? `${current.back}. ${
                          current.marking_points?.length
                            ? "Marking points: " + current.marking_points.join(". ")
                            : ""
                        }`
                      : `${current.marks_tag} question. ${current.front}`;
                    speakText(textToRead, 1.0, isKannada);
                  }}
                  className="rounded-lg bg-white/90 p-1.5 text-slate-600 ring-1 ring-slate-200 hover:text-brand-600"
                  title="Listen aloud"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="my-5 space-y-3">
              <p
                className={`whitespace-pre-wrap leading-relaxed ${
                  flipped
                    ? "text-sm font-semibold text-slate-900"
                    : "text-base font-extrabold text-slate-900 sm:text-lg"
                }`}
              >
                {flipped ? current.back : current.front}
              </p>

              {flipped && Array.isArray(current.marking_points) && current.marking_points.length > 0 && (
                <div className="rounded-2xl bg-white/90 p-3 ring-1 ring-emerald-200/80">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                    CISCE Step-Wise Marking Breakdown ({current.marks_tag})
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {current.marking_points.map((pt, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-0.5 font-bold text-emerald-600">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {flipped && current.memory_clue && (
                <div className="rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-200/80">
                  <strong>Examiner Tip / Memory Clue:</strong> {current.memory_clue}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>{flipped ? "Tap card to flip back to question" : "Tap card to reveal board answer & marking scheme"}</span>
              <span className="text-[10px] text-slate-400">AI practice</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  setIndex((i) => Math.max(0, i - 1));
                  setFlipped(false);
                }}
                className="btn-secondary py-1.5 text-xs disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button
                type="button"
                disabled={index >= filteredCards.length - 1}
                onClick={() => {
                  setIndex((i) => Math.min(filteredCards.length - 1, i + 1));
                  setFlipped(false);
                }}
                className="btn-secondary py-1.5 text-xs disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => markCard("review")}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Review Again
              </button>
              <button
                type="button"
                onClick={() => markCard("known")}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> I Know This
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
