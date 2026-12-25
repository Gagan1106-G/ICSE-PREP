"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Search,
  Sparkles,
  Target
} from "lucide-react";
import type { ChapterRecord, StudentTopicMastery, TopicRecord } from "@/types/database";

const STAGE_LABELS: Record<number, string> = {
  0: "Diagnostic Ready",
  1: "Stage 1: Concept",
  2: "Stage 2: Worked Example",
  3: "Stage 3: Guided Practice",
  4: "Stage 4: Mastery Check"
};

export function TutorHubClient({
  chapters,
  topics,
  masteryRows
}: {
  chapters: ChapterRecord[];
  topics: TopicRecord[];
  masteryRows: StudentTopicMastery[];
}) {
  const [queryText, setQueryText] = useState("");
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    chapters.slice(0, 2).forEach((c) => {
      init[c.id] = true;
    });
    return init;
  });

  const masteryMap = useMemo(
    () => new Map(masteryRows.map((m) => [m.topic_id, m])),
    [masteryRows]
  );

  const stats = useMemo(() => {
    const practiced = masteryRows.length;
    const avgMastery =
      practiced > 0
        ? Math.round(
            masteryRows.reduce((sum, m) => sum + Number(m.mastery_score || 0), 0) / practiced
          )
        : 0;
    const masteredCount = masteryRows.filter((m) => Number(m.mastery_score) >= 80).length;
    return { practiced, avgMastery, masteredCount };
  }, [masteryRows]);

  const filteredChapters = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return chapters
      .map((ch) => {
        const chTopics = topics.filter((t) => t.chapter_id === ch.id);
        if (!q) return { chapter: ch, topics: chTopics };
        const chapterMatches = ch.name.toLowerCase().includes(q);
        const matchingTopics = chapterMatches
          ? chTopics
          : chTopics.filter((t) => t.name.toLowerCase().includes(q));
        return { chapter: ch, topics: matchingTopics };
      })
      .filter((group) => group.topics.length > 0);
  }, [chapters, topics, queryText]);

  function toggleChapter(id: string) {
    setExpandedChapters((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-5">
      {/* Overall Mastery Summary Bar */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Average Mastery</span>
            <Target className="h-4 w-4 text-brand-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{stats.avgMastery}%</span>
            <span className="text-xs text-slate-500">across {stats.practiced} practiced</span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500 transition-all duration-500"
              style={{ width: `${stats.avgMastery}%` }}
            />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Mastered Topics (80%+)</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{stats.masteredCount}</span>
            <span className="text-xs text-slate-500">of {topics.length} total topics</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Complete the 4-stage loop + exit check to push any topic past 80%.
          </p>
        </div>

        <div className="glass-card flex flex-col justify-between rounded-2xl p-4">
          <label className="text-xs font-semibold text-slate-500">Quick Topic Search</label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search chapter or topic..."
              className="glass-input pl-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Chapter Accordions with Topic Cards */}
      <div className="space-y-3.5">
        {filteredChapters.map(({ chapter, topics: chTopics }) => {
          const isOpen = queryText.trim().length > 0 || Boolean(expandedChapters[chapter.id]);
          const chAvg = (() => {
            const scores = chTopics
              .map((t) => masteryMap.get(t.id)?.mastery_score)
              .filter((s): s is number => typeof s === "number");
            if (scores.length === 0) return null;
            return Math.round(scores.reduce((a, b) => a + Number(b), 0) / scores.length);
          })();

          return (
            <div key={chapter.id} className="glass-panel rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => toggleChapter(chapter.id)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-white/60"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-extrabold text-white">
                    Ch {chapter.chapter_number}
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                      {chapter.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {chTopics.length} topic{chTopics.length === 1 ? "" : "s"}
                      {chAvg !== null ? ` • Chapter avg mastery: ${chAvg}%` : ""}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-300 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <div className="disclosure-content" data-open={isOpen}>
                <div className="disclosure-inner">
                  <div className="grid gap-3 border-t border-slate-200/60 p-4 sm:grid-cols-2 sm:p-5">
                    {chTopics.map((topic) => {
                      const m = masteryMap.get(topic.id);
                      const score = Math.round(Number(m?.mastery_score ?? 0));
                      const stage = Number(m?.current_stage ?? 0);
                      const isMastered = score >= 80;

                      return (
                        <Link
                          key={topic.id}
                          href={`/tutor/${topic.id}`}
                          className="glass-card-interactive group flex flex-col justify-between rounded-2xl p-4"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200/80">
                                {isMastered ? (
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <BookOpen className="h-3 w-3 text-brand-600" />
                                )}
                                {STAGE_LABELS[stage] ?? "Start"}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                                  score >= 80
                                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                    : score >= 40
                                      ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                      : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {m ? `${score}% Mastery` : "Not started"}
                              </span>
                            </div>

                            <h3 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-brand-700">
                              {topic.name}
                            </h3>

                            {m && (
                              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200/80">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    score >= 80
                                      ? "bg-emerald-500"
                                      : score >= 40
                                        ? "bg-amber-500"
                                        : "bg-brand-500"
                                  }`}
                                  style={{ width: `${Math.max(4, score)}%` }}
                                />
                              </div>
                            )}
                          </div>

                          <div className="mt-3.5 flex items-center justify-between text-xs font-semibold text-brand-700">
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="h-3.5 w-3.5" />
                              {m ? "Continue 4-Stage Tutor" : "Start 0–100% Diagnostic"}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                          </div>
                        </Link>
                      );
                    })}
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
