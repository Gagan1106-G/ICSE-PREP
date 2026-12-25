"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Target,
  Video,
  X
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { TutorVoiceAssistant } from "@/components/TutorVoiceAssistant";
import { TopicFlashcardsPanel } from "@/components/TopicFlashcardsPanel";
import type {
  StudentTopicMastery,
  TopicVideoRecord,
  TutorChatMessage,
  TutorDiagnosticQuestion,
  TutorLessonPack,
  VideoChapterTimestamp
} from "@/types/database";

const STAGES = [
  { id: 0, label: "Diagnostic", short: "0–100%" },
  { id: 1, label: "Core Concept", short: "Stage 1" },
  { id: 2, label: "Worked Example", short: "Stage 2" },
  { id: 3, label: "Guided Practice", short: "Stage 3" },
  { id: 4, label: "Mastery & Doubts", short: "Stage 4" },
  { id: 5, label: "Flashcards", short: "Revise" }
];

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function TutorWorkspaceClient({
  topicId,
  subjectName,
  chapterName,
  topicName,
  initialMastery,
  initialLesson,
  initialMessages,
  initialVideos,
  youtubeApiConfigured,
  isAdmin
}: {
  topicId: string;
  subjectName: string;
  chapterName: string;
  topicName: string;
  initialMastery: StudentTopicMastery | null;
  initialLesson: TutorLessonPack | null;
  initialMessages: TutorChatMessage[];
  initialVideos: TopicVideoRecord[];
  youtubeApiConfigured: boolean;
  isAdmin: boolean;
}) {
  const { notify } = useToast();
  const [mastery, setMastery] = useState<StudentTopicMastery | null>(initialMastery);
  const [activeStage, setActiveStage] = useState<number>(
    initialMastery ? Math.min(4, Math.max(1, Number(initialMastery.current_stage))) : 0
  );

  // Stage 0: Diagnostic state
  const [diagQuestions, setDiagQuestions] = useState<TutorDiagnosticQuestion[]>([]);
  const [diagSelected, setDiagSelected] = useState<Record<number, number>>({});
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagSubmitting, setDiagSubmitting] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    diagnostic_score: number;
    correct_count: number;
    total_questions: number;
    weak_areas: string[];
    breakdown: Array<{
      id: number;
      sub_concept: string;
      picked_index: number;
      correct_index: number;
      is_correct: boolean;
      explanation: string;
    }>;
  } | null>(null);

  // Stages 1–4 lesson pack
  const [lesson, setLesson] = useState<TutorLessonPack | null>(initialLesson);
  const [lessonLoading, setLessonLoading] = useState(false);

  // Stage 3 guided practice
  const [showHint, setShowHint] = useState(false);
  const [studentAnswer, setStudentAnswer] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<{
    score_awarded: number;
    max_marks: number;
    strengths: string[];
    missing_points: string[];
    feedback: string;
    improved_board_answer: string;
  } | null>(null);

  // Stage 4 exit checkpoint
  const [checkSelected, setCheckSelected] = useState<Record<number, number>>({});
  const [checkSubmitting, setCheckSubmitting] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    checkpoint_score: number;
    correct_count: number;
    total_questions: number;
    results: Array<{
      id: number;
      picked_index: number;
      correct_index: number;
      is_correct: boolean;
      explanation: string;
    }>;
  } | null>(null);

  // Doubt chat
  const [messages, setMessages] = useState<TutorChatMessage[]>(initialMessages);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);

  // Safe YouTube Videos + Exact Timestamp Jumping
  const [videosOpen, setVideosOpen] = useState(true);
  const [videos, setVideos] = useState<TopicVideoRecord[]>(initialVideos);
  const [fetchingVideos, setFetchingVideos] = useState(false);
  const [playingVideo, setPlayingVideo] = useState<TopicVideoRecord | null>(null);
  const [playerStartSeconds, setPlayerStartSeconds] = useState<number>(0);
  const [playerSeekNonce, setPlayerSeekNonce] = useState<number>(0);
  const [chapterSearch, setChapterSearch] = useState<string>("");

  const masteryScore = Math.round(Number(mastery?.mastery_score ?? 0));
  const completedStages = Array.isArray(mastery?.completed_stages) ? mastery.completed_stages : [];

  const safeYoutubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `ICSE Class 10 ${subjectName} ${chapterName} ${topicName}`
  )}`;

  function openVideoAt(video: TopicVideoRecord, startSeconds?: number | null) {
    const start =
      typeof startSeconds === "number" && startSeconds >= 0
        ? startSeconds
        : typeof video.matched_start_seconds === "number" && video.matched_start_seconds >= 0
          ? video.matched_start_seconds
          : 0;
    setPlayingVideo(video);
    setPlayerStartSeconds(start);
    setPlayerSeekNonce((n) => n + 1);
    setChapterSearch("");
  }

  function jumpToTimestamp(seconds: number) {
    setPlayerStartSeconds(Math.max(0, Math.floor(seconds)));
    setPlayerSeekNonce((n) => n + 1);
  }

  async function startDiagnostic() {
    setDiagLoading(true);
    setDiagResult(null);
    setDiagSelected({});
    try {
      const res = await fetch("/api/tutor/diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, action: "generate" })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not start diagnostic");
      setDiagQuestions(json.questions || []);
    } catch (err) {
      notify({
        tone: "error",
        title: "Diagnostic failed",
        description: err instanceof Error ? err.message : "Could not generate diagnostic."
      });
    } finally {
      setDiagLoading(false);
    }
  }

  async function submitDiagnostic() {
    if (diagQuestions.length === 0) return;
    setDiagSubmitting(true);
    try {
      const selected_indices = diagQuestions.map((_, idx) => diagSelected[idx] ?? -1);
      const res = await fetch("/api/tutor/diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic_id: topicId,
          action: "submit",
          questions: diagQuestions,
          selected_indices
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not grade diagnostic");
      setDiagResult(json);
      if (json.mastery) setMastery(json.mastery);
      setLesson(null);
      notify({
        tone: "success",
        title: `Diagnostic complete: ${json.diagnostic_score}%`,
        description: "Your 4-stage lesson is now personalized to your weak areas."
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Grading failed",
        description: err instanceof Error ? err.message : "Could not submit diagnostic."
      });
    } finally {
      setDiagSubmitting(false);
    }
  }

  async function loadLesson(forceRefresh = false) {
    setLessonLoading(true);
    try {
      const res = await fetch("/api/tutor/lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, force_refresh: forceRefresh })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load lesson");
      setLesson(json.lesson);
    } catch (err) {
      notify({
        tone: "error",
        title: "Lesson generation failed",
        description: err instanceof Error ? err.message : "Could not generate 4-stage lesson."
      });
    } finally {
      setLessonLoading(false);
    }
  }

  async function goToStage(stageNum: number) {
    setActiveStage(stageNum);
    if (stageNum >= 1 && stageNum <= 4 && !lesson && !lessonLoading) {
      await loadLesson(false);
    }
  }

  async function completeStageAndAdvance(stageCompleted: number) {
    try {
      const res = await fetch("/api/tutor/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, stage_completed: stageCompleted })
      });
      const json = await res.json();
      if (res.ok && json.mastery) setMastery(json.mastery);
    } catch {
      // Non-blocking progress update
    }
    await goToStage(Math.min(4, stageCompleted + 1));
  }

  async function submitGuidedPractice(e: React.FormEvent) {
    e.preventDefault();
    if (!lesson || !studentAnswer.trim()) return;
    setEvaluating(true);
    try {
      const gp = lesson.stage3_guided_practice;
      const res = await fetch("/api/tutor/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic_id: topicId,
          prompt: gp.prompt,
          marks: gp.marks,
          expected_key_points: gp.expected_key_points,
          student_answer: studentAnswer
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not evaluate answer");
      setEvaluation(json.evaluation);
      if (json.mastery) setMastery(json.mastery);
      notify({
        tone: "success",
        title: `Scored ${json.evaluation.score_awarded} / ${json.evaluation.max_marks} marks`,
        description: "Review your board-exam feedback, then move to Stage 4 Mastery Check."
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Evaluation failed",
        description: err instanceof Error ? err.message : "Could not grade your attempt."
      });
    } finally {
      setEvaluating(false);
    }
  }

  async function submitMasteryCheckpoint() {
    if (!lesson?.stage4_checkpoint?.length) return;
    setCheckSubmitting(true);
    try {
      const selected_indices = lesson.stage4_checkpoint.map((_, idx) => checkSelected[idx] ?? -1);
      const res = await fetch("/api/tutor/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic_id: topicId,
          checkpoint_questions: lesson.stage4_checkpoint,
          selected_indices
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not grade checkpoint");
      setCheckResult(json);
      if (json.mastery) setMastery(json.mastery);
      notify({
        tone: "success",
        title: `Mastery updated to ${Math.round(Number(json.mastery?.mastery_score ?? 0))}%!`,
        description: `You got ${json.correct_count}/${json.total_questions} on the exit check.`
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Checkpoint failed",
        description: err instanceof Error ? err.message : "Could not save mastery score."
      });
    } finally {
      setCheckSubmitting(false);
    }
  }

  async function sendDoubt(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || chatSending) return;
    const text = chatInput.trim();
    setChatInput("");
    setChatSending(true);
    try {
      const res = await fetch("/api/tutor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, message: text })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not answer doubt");
      setMessages(json.messages || []);
    } catch (err) {
      notify({
        tone: "error",
        title: "Doubt solver failed",
        description: err instanceof Error ? err.message : "Could not send message."
      });
    } finally {
      setChatSending(false);
    }
  }

  async function handleFetchSafeVideos() {
    setFetchingVideos(true);
    try {
      const res = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fetch videos");
      const fetched: TopicVideoRecord[] = json.videos || [];
      setVideos(fetched);
      const matchedCount = fetched.filter((v) => typeof v.matched_start_seconds === "number").length;
      notify({
        tone: "success",
        title: "Safe educational videos loaded",
        description:
          matchedCount > 0
            ? `Found ${fetched.length} video(s) — ${matchedCount} with exact topic jump timestamps!`
            : `Found ${fetched.length} embeddable YouTube video(s) via SafeSearch.`
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Could not load videos",
        description: err instanceof Error ? err.message : "YouTube fetch failed."
      });
    } finally {
      setFetchingVideos(false);
    }
  }

  const activeVideoChapters: VideoChapterTimestamp[] = Array.isArray(playingVideo?.chapters_json)
    ? playingVideo.chapters_json
    : [];
  const filteredModalChapters = activeVideoChapters.filter((ch) =>
    !chapterSearch.trim()
      ? true
      : ch.label.toLowerCase().includes(chapterSearch.trim().toLowerCase())
  );

  const lessonSpeechText = lesson
    ? [
        `Topic: ${lesson.stage1_concept.title || topicName}.`,
        lesson.stage1_concept.summary,
        lesson.stage1_concept.intuition_analogy
          ? `Real life intuition: ${lesson.stage1_concept.intuition_analogy}`
          : "",
        ...(lesson.stage1_concept.key_definitions || []).map(
          (d) => `${d.term}: ${d.definition}`
        ),
        ...(lesson.stage1_concept.formulas_and_units || []).map(
          (f) => `Formula ${f.formula}, meaning ${f.meaning}, S I unit ${f.si_unit}.`
        )
      ]
        .filter(Boolean)
        .join(" ")
    : `Topic: ${topicName} in ICSE Class 10 ${subjectName}, chapter ${chapterName}. Open Stage 1 Core Concept to load the full personalized explanation, or start the interactive Voice Viva right now to test your understanding.`;

  return (
    <div className="space-y-5">
      {/* Live Mastery + 5-Stage Stepper */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white shadow-glow">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  Mastery Score: {masteryScore}%
                </span>
                {mastery?.diagnostic_score !== null && mastery?.diagnostic_score !== undefined && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Diagnostic: {Math.round(Number(mastery.diagnostic_score))}%
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2 w-48 overflow-hidden rounded-full bg-slate-200/80 sm:w-64">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    masteryScore >= 80
                      ? "bg-emerald-500"
                      : masteryScore >= 40
                        ? "bg-amber-500"
                        : "bg-brand-600"
                  }`}
                  style={{ width: `${Math.max(4, masteryScore)}%` }}
                />
              </div>
            </div>
          </div>

          {mastery?.weak_areas && mastery.weak_areas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-slate-500">Focus areas:</span>
              {mastery.weak_areas.map((w, i) => (
                <span
                  key={i}
                  className="rounded-lg bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200/70"
                >
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Stage Stepper */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((st) => {
            const isCurrent = activeStage === st.id;
            const isDone = completedStages.includes(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => goToStage(st.id)}
                className={`flex items-center justify-between rounded-2xl px-3 py-2.5 text-left transition-all ${
                  isCurrent
                    ? "bg-slate-900 text-white shadow-sm"
                    : isDone
                      ? "bg-emerald-50/90 text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100/70"
                      : "bg-white/80 text-slate-700 ring-1 ring-slate-200/80 hover:bg-white"
                }`}
              >
                <div>
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isCurrent ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    {st.short}
                  </div>
                  <div className="text-xs font-bold">{st.label}</div>
                </div>
                {isDone && !isCurrent && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Voice Read-Aloud & Two-Way Interactive Voice Viva */}
      <TutorVoiceAssistant
        topicId={topicId}
        subjectName={subjectName}
        topicName={topicName}
        lessonSpeechText={lessonSpeechText}
      />

      {/* Stage Content Workspace */}
      <div className="glass-card rounded-3xl p-5 sm:p-6">
        {/* STAGE 0: 0–100% DIAGNOSTIC */}
        {activeStage === 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Stage 0: Quick 0–100% Diagnostic
                </h2>
                <p className="text-xs text-slate-600">
                  4 quick questions (recall, conceptual, application &amp; numerical) to measure
                  your baseline and personalize the 4-stage lesson.
                </p>
              </div>
              <button
                type="button"
                disabled={diagLoading}
                onClick={startDiagnostic}
                className="btn-primary"
              >
                {diagLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {diagQuestions.length > 0 ? "New Diagnostic" : "Start 4-Question Diagnostic"}
              </button>
            </div>

            {diagQuestions.length === 0 && !diagLoading && (
              <div className="rounded-2xl bg-white/75 p-6 text-center ring-1 ring-slate-200/70">
                <p className="text-sm font-semibold text-slate-800">
                  Ready to check what you already know about {topicName}?
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Takes ~2 minutes. You can also jump straight to Stage 1 if you&apos;re learning
                  this topic for the first time.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={startDiagnostic} className="btn-primary">
                    Start Diagnostic Quiz
                  </button>
                  <button type="button" onClick={() => goToStage(1)} className="btn-secondary">
                    Skip to Stage 1: Core Concept
                  </button>
                </div>
              </div>
            )}

            {diagQuestions.length > 0 && (
              <div className="space-y-4">
                {diagQuestions.map((q, idx) => {
                  const resItem = diagResult?.breakdown[idx];
                  return (
                    <div
                      key={q.id || idx}
                      className="rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/80"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-bold text-white">
                          Q{idx + 1}
                        </span>
                        <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-semibold capitalize text-brand-700">
                          {q.skill_tag}
                        </span>
                        <span className="text-slate-500">{q.sub_concept}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-900">{q.question}</p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const picked = diagSelected[idx] === oIdx;
                          const isCorrectOpt = resItem && oIdx === resItem.correct_index;
                          const isWrongPick = resItem && picked && !resItem.is_correct;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={Boolean(diagResult)}
                              onClick={() =>
                                setDiagSelected((prev) => ({ ...prev, [idx]: oIdx }))
                              }
                              className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                                isCorrectOpt
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                                  : isWrongPick
                                    ? "border-rose-400 bg-rose-50 text-rose-900"
                                    : picked
                                      ? "border-brand-500 bg-brand-50 text-brand-900 ring-1 ring-brand-400"
                                      : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {resItem && (
                        <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <strong>{resItem.is_correct ? "Correct:" : "Explanation:"}</strong>{" "}
                          {resItem.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}

                {!diagResult ? (
                  <button
                    type="button"
                    disabled={
                      diagSubmitting || Object.keys(diagSelected).length < diagQuestions.length
                    }
                    onClick={submitDiagnostic}
                    className="btn-primary w-full sm:w-auto"
                  >
                    {diagSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Submit Diagnostic &amp; Get 0–100% Score
                  </button>
                ) : (
                  <div className="flex flex-col gap-3 rounded-2xl bg-emerald-50/85 p-4 ring-1 ring-emerald-200 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-emerald-950">
                        Diagnostic Score: {diagResult.diagnostic_score}% ({diagResult.correct_count}
                        /{diagResult.total_questions})
                      </p>
                      <p className="text-xs text-emerald-800">
                        {diagResult.weak_areas.length > 0
                          ? `We'll focus Stage 1–3 on: ${diagResult.weak_areas.join(", ")}.`
                          : "Awesome baseline! Let's sharpen your board-exam presentation in Stages 1–4."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStage(1)}
                      className="btn-primary shrink-0"
                    >
                      Start Stage 1: Core Concept
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* LOADING LESSON FOR STAGES 1–4 */}
        {activeStage >= 1 && activeStage <= 4 && lessonLoading && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
            <p className="mt-3 text-sm font-bold text-slate-900">
              Building your personalized 4-stage ICSE {subjectName} lesson...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Grounded in your stored syllabus &amp; board paper context.
            </p>
          </div>
        )}

        {/* STAGE 1: CORE CONCEPT & INTUITION */}
        {activeStage === 1 && !lessonLoading && lesson && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                  Stage 1 of 4 • Concept &amp; Intuition
                </span>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {lesson.stage1_concept.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => loadLesson(true)}
                className="btn-secondary text-xs"
                title="Regenerate lesson"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh Lesson
              </button>
            </div>

            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {lesson.stage1_concept.summary}
            </p>

            <div className="rounded-2xl bg-indigo-50/80 p-4 ring-1 ring-indigo-200/80">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                <Lightbulb className="h-4 w-4 text-indigo-600" />
                Real-Life Intuition
              </div>
              <p className="mt-1 text-xs leading-relaxed text-indigo-950">
                {lesson.stage1_concept.intuition_analogy}
              </p>
            </div>

            {lesson.stage1_concept.key_definitions?.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  ICSE Board-Ready Definitions
                </h3>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {lesson.stage1_concept.key_definitions.map((d, i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-white/85 p-3.5 ring-1 ring-slate-200/80"
                    >
                      <p className="text-xs font-extrabold text-slate-900">{d.term}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{d.definition}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {lesson.stage1_concept.formulas_and_units?.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Key Formulas &amp; SI Units
                </h3>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {lesson.stage1_concept.formulas_and_units.map((f, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-3 rounded-2xl bg-white/90 p-3.5 ring-1 ring-slate-200/80"
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-brand-700">{f.formula}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{f.meaning}</p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
                        SI: {f.si_unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4">
              <p className="text-xs text-slate-500">{lesson.stage1_concept.syllabus_scope_note}</p>
              <button
                type="button"
                onClick={() => completeStageAndAdvance(1)}
                className="btn-primary"
              >
                Got it → Stage 2: Worked Example
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: WORKED ICSE BOARD EXAMPLE */}
        {activeStage === 2 && !lessonLoading && lesson && (
          <div className="space-y-5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                Stage 2 of 4 • Worked ICSE Board Example
              </span>
              <h2 className="text-xl font-extrabold text-slate-900">
                How CISCE Awards Full Marks ({lesson.stage2_worked_example.marks} Marks)
              </h2>
            </div>

            <div className="rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200/80">
              <span className="rounded-lg bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">
                AI practice • {lesson.stage2_worked_example.marks} marks
              </span>
              <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-slate-900">
                {lesson.stage2_worked_example.question_text}
              </p>
            </div>

            <ol className="space-y-2.5">
              {lesson.stage2_worked_example.steps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start justify-between gap-3 rounded-2xl bg-white p-3.5 text-xs shadow-sm ring-1 ring-slate-200/70"
                >
                  <div>
                    <span className="font-bold text-slate-900">
                      Step {step.step || idx + 1}:{" "}
                    </span>
                    <span className="whitespace-pre-wrap text-slate-700">
                      {step.expected_point}
                    </span>
                    {step.examiner_tip && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Examiner Tip: {step.examiner_tip}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 ring-1 ring-emerald-200">
                    +{step.marks}
                  </span>
                </li>
              ))}
            </ol>

            <div className="rounded-2xl bg-emerald-50/80 p-3.5 text-xs text-emerald-950 ring-1 ring-emerald-200">
              <strong>Final Board Answer:</strong> {lesson.stage2_worked_example.final_answer}
            </div>

            {lesson.stage2_worked_example.common_pitfalls?.length > 0 && (
              <div className="rounded-2xl bg-amber-50/85 p-4 ring-1 ring-amber-200">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Common ICSE Board Pitfalls to Avoid
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-950">
                  {lesson.stage2_worked_example.common_pitfalls.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end border-t border-slate-200/60 pt-4">
              <button
                type="button"
                onClick={() => completeStageAndAdvance(2)}
                className="btn-primary"
              >
                Try It Myself → Stage 3: Guided Practice
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: GUIDED PRACTICE */}
        {activeStage === 3 && !lessonLoading && lesson && (
          <div className="space-y-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                Stage 3 of 4 • Guided Check-Your-Understanding
              </span>
              <h2 className="text-xl font-extrabold text-slate-900">
                Your Turn ({lesson.stage3_guided_practice.marks} Marks)
              </h2>
            </div>

            <div className="rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200/80">
              <p className="whitespace-pre-wrap text-sm font-semibold text-slate-900">
                {lesson.stage3_guided_practice.prompt}
              </p>
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {showHint ? "Hide Hint" : "Need a gentle hint?"}
              </button>
              {showHint && (
                <p className="mt-2 rounded-xl bg-indigo-50/80 px-3 py-2 text-xs text-indigo-950">
                  <strong>Hint:</strong> {lesson.stage3_guided_practice.hint}
                </p>
              )}
            </div>

            <form onSubmit={submitGuidedPractice} className="space-y-3">
              <textarea
                rows={4}
                value={studentAnswer}
                onChange={(e) => setStudentAnswer(e.target.value)}
                placeholder="Write your step-by-step ICSE answer here (include Given, Formula, Substitution, and SI Unit if numerical)..."
                className="glass-input resize-y text-sm"
                required
              />
              <button
                type="submit"
                disabled={evaluating || !studentAnswer.trim()}
                className="btn-primary"
              >
                {evaluating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Check My Answer (ICSE Marks Feedback)
              </button>
            </form>

            {evaluation && (
              <div className="space-y-3 rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200 animate-fade-in-up">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900">
                    AI Practice Score: {evaluation.score_awarded} / {evaluation.max_marks} marks
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-amber-200">
                    AI practice feedback
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700">{evaluation.feedback}</p>

                <div className="grid gap-3 sm:grid-cols-2">
                  {evaluation.strengths.length > 0 && (
                    <div className="rounded-xl bg-emerald-50/80 p-3 text-xs text-emerald-950">
                      <strong className="block font-bold">What you nailed:</strong>
                      <ul className="mt-1 list-disc pl-4">
                        {evaluation.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {evaluation.missing_points.length > 0 && (
                    <div className="rounded-xl bg-amber-50/80 p-3 text-xs text-amber-950">
                      <strong className="block font-bold">To score full board marks:</strong>
                      <ul className="mt-1 list-disc pl-4">
                        {evaluation.missing_points.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {evaluation.improved_board_answer && (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-800 ring-1 ring-slate-200/70">
                    <strong className="block font-bold text-slate-900">
                      Board-Standard Model Answer:
                    </strong>
                    <p className="mt-1 whitespace-pre-wrap">{evaluation.improved_board_answer}</p>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button type="button" onClick={() => goToStage(4)} className="btn-primary">
                    Continue to Stage 4: Mastery Check
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STAGE 4: MASTERY CHECKPOINT & DOUBTS CHAT */}
        {activeStage === 4 && !lessonLoading && lesson && (
          <div className="space-y-6">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                Stage 4 of 4 • Mastery Checkpoint &amp; Doubt Solver
              </span>
              <h2 className="text-xl font-extrabold text-slate-900">
                Exit Check to Lock In Your Mastery Score
              </h2>
            </div>

            <div className="space-y-3.5">
              {lesson.stage4_checkpoint.map((q, idx) => {
                const resItem = checkResult?.results[idx];
                return (
                  <div
                    key={q.id || idx}
                    className="rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/80"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {q.question}
                    </p>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const picked = checkSelected[idx] === oIdx;
                        const isCorrectOpt = resItem && oIdx === resItem.correct_index;
                        const isWrongPick = resItem && picked && !resItem.is_correct;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={Boolean(checkResult)}
                            onClick={() =>
                              setCheckSelected((prev) => ({ ...prev, [idx]: oIdx }))
                            }
                            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                              isCorrectOpt
                                ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                                : isWrongPick
                                  ? "border-rose-400 bg-rose-50 text-rose-900"
                                  : picked
                                    ? "border-brand-500 bg-brand-50 text-brand-900 ring-1 ring-brand-400"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {resItem && (
                      <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        {resItem.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              {!checkResult ? (
                <button
                  type="button"
                  disabled={
                    checkSubmitting ||
                    Object.keys(checkSelected).length < lesson.stage4_checkpoint.length
                  }
                  onClick={submitMasteryCheckpoint}
                  className="btn-primary"
                >
                  {checkSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Award className="h-4 w-4" />
                  )}
                  Complete Mastery Check
                </button>
              ) : (
                <div className="rounded-2xl bg-emerald-50/90 p-4 text-xs text-emerald-950 ring-1 ring-emerald-200">
                  <strong className="text-sm">
                    Exit Check: {checkResult.checkpoint_score}% — Updated Topic Mastery:{" "}
                    {masteryScore}%
                  </strong>
                  <p className="mt-0.5">
                    Saved to your profile! Ask any remaining doubts below or jump straight to this
                    topic inside a safe video.
                  </p>
                </div>
              )}
            </div>

            {/* Interactive Doubt Solver */}
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                  <MessageCircle className="h-4 w-4 text-brand-600" />
                  Ask AI Tutor Any Doubt about {topicName}
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  AI practice
                </span>
              </div>

              {messages.length > 0 && (
                <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {messages.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === "student"
                          ? "ml-8 bg-brand-600 text-white"
                          : "mr-8 bg-slate-100 text-slate-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={sendDoubt} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Ask anything about ${topicName}...`}
                  className="glass-input text-xs"
                />
                <button
                  type="submit"
                  disabled={chatSending || !chatInput.trim()}
                  className="btn-primary shrink-0 px-4"
                >
                  {chatSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* STAGE 5: INTERACTIVE TOPIC FLASHCARDS */}
        {activeStage === 5 && (
          <TopicFlashcardsPanel
            topicId={topicId}
            subjectName={subjectName}
            topicName={topicName}
          />
        )}
      </div>

      {/* Progressive Disclosure: Approved Safe YouTube Videos with Exact Topic Timestamp Jump */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setVideosOpen((o) => !o)}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-white/60"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
              <Video className="h-4 w-4" />
            </span>
            Safe Educational Videos &amp; Exact Topic Timestamps ({videos.length})
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${
              videosOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="disclosure-content" data-open={videosOpen}>
          <div className="disclosure-inner">
            <div className="space-y-4 border-t border-slate-200/60 p-5 sm:p-6">
              {!youtubeApiConfigured ? (
                <div className="flex flex-col gap-3 rounded-2xl bg-white/80 p-4 ring-1 ring-slate-200/80 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      YouTube Data API v3 key not set yet
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Add{" "}
                      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                        YOUTUBE_API_KEY
                      </code>{" "}
                      to{" "}
                      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                        .env.local
                      </code>{" "}
                      to fetch real SafeSearch videos with automatic topic timestamp jumping, or
                      open a direct YouTube search now:
                    </p>
                  </div>
                  <a
                    href={safeYoutubeSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary shrink-0 text-xs"
                  >
                    Search on YouTube
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    When a full-lesson video lists creator timestamps, we automatically jump
                    straight to <strong>{topicName}</strong>.
                  </p>
                  <button
                    type="button"
                    disabled={fetchingVideos}
                    onClick={handleFetchSafeVideos}
                    className="btn-secondary text-xs"
                  >
                    {fetchingVideos ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    {videos.length > 0 ? "Refresh Safe Videos" : "Fetch Safe Videos for Topic"}
                  </button>
                </div>
              )}

              {videos.length > 0 && (
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {videos.map((v) => {
                    const hasMatch = typeof v.matched_start_seconds === "number";
                    const chapterCount = Array.isArray(v.chapters_json) ? v.chapters_json.length : 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => openVideoAt(v, v.matched_start_seconds)}
                        className="glass-card-interactive group flex flex-col overflow-hidden rounded-2xl text-left"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={v.thumbnail_url}
                            alt={v.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 transition group-hover:bg-slate-950/40">
                            <PlayCircle className="h-11 w-11 text-white drop-shadow" />
                          </div>
                          {v.duration_text && (
                            <span className="absolute bottom-2 right-2 rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {v.duration_text}
                            </span>
                          )}
                          {hasMatch && (
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                              <Clock className="h-3 w-3" />
                              Starts at {formatSeconds(v.matched_start_seconds!)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-3">
                          <div>
                            <p className="line-clamp-2 text-xs font-bold text-slate-900">
                              {v.title}
                            </p>
                            {hasMatch && v.matched_chapter_label && (
                              <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200/70">
                                Direct jump: {v.matched_chapter_label}
                              </p>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                            <span className="truncate">{v.channel_title}</span>
                            {chapterCount > 0 && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {chapterCount} chapters
                              </span>
                            )}
                            {isAdmin && v.approval_status === "pending" && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Pending
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Frosted-Glass Video Player Modal with Interactive Chapter Jump Pills */}
      {playingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-slate-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0 pr-4">
                <p className="truncate text-sm font-bold">{playingVideo.title}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{playingVideo.channel_title}</span>
                  {playerStartSeconds > 0 && (
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      Playing from {formatSeconds(playerStartSeconds)}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                aria-label="Close video"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="aspect-video w-full shrink-0 bg-black">
              <iframe
                key={`${playingVideo.youtube_video_id}-${playerStartSeconds}-${playerSeekNonce}`}
                src={`https://www.youtube-nocookie.com/embed/${playingVideo.youtube_video_id}?start=${playerStartSeconds}&autoplay=1&rel=0`}
                title={playingVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>

            {/* Real Creator Timestamps Jump Bar */}
            <div className="max-h-48 overflow-y-auto border-t border-white/10 bg-slate-900/95 p-3.5 text-white">
              {activeVideoChapters.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Jump Directly to a Topic in This Video ({activeVideoChapters.length})
                    </span>
                    <div className="relative w-48">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={chapterSearch}
                        onChange={(e) => setChapterSearch(e.target.value)}
                        placeholder="Filter timestamps..."
                        className="w-full rounded-lg border border-white/15 bg-white/10 py-1 pl-8 pr-2 text-xs text-white placeholder:text-slate-400 outline-none focus:border-brand-400"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {filteredModalChapters.map((ch) => {
                      const isActive = playerStartSeconds === ch.seconds;
                      const isMatchedTopic = playingVideo.matched_start_seconds === ch.seconds;
                      return (
                        <button
                          key={ch.seconds}
                          type="button"
                          onClick={() => jumpToTimestamp(ch.seconds)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                            isActive
                              ? "bg-brand-600 text-white shadow"
                              : isMatchedTopic
                                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50 hover:bg-emerald-500/30"
                                : "bg-white/10 text-slate-200 hover:bg-white/20"
                          }`}
                        >
                          <span className="font-mono text-[11px] font-bold opacity-85">
                            {ch.time_label}
                          </span>
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  This video creator didn&apos;t include chapter timestamps in the YouTube
                  description — playing from the start (0:00).
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
