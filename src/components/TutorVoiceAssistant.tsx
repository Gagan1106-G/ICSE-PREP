"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Play,
  Send,
  Sparkles,
  Square,
  UserRound,
  Volume2,
  VolumeX
} from "lucide-react";

export type VoiceGender = "female" | "male";

const VOICE_GENDER_KEY = "icse_tutor_voice_gender";

export function getSavedVoiceGender(): VoiceGender {
  if (typeof window === "undefined") return "female";
  const saved = window.localStorage.getItem(VOICE_GENDER_KEY);
  return saved === "male" ? "male" : "female";
}

export function setSavedVoiceGender(gender: VoiceGender) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VOICE_GENDER_KEY, gender);
}

const FEMALE_VOICE_RE =
  /female|heera|neerja|swara|sapna|zira|samantha|victoria|karen|moira|tessa|aria|jenny|sara|sonia|natasha|veena|lekha|priya|aditi|kalpana|hazel|susan/i;
const MALE_VOICE_RE =
  /male|ravi|prabhat|madhur|gagan|david|mark|daniel|guy|ryan|george|alex|fred|arjun|hemant|richard|james/i;

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  isKannada: boolean,
  gender: VoiceGender
): { voice: SpeechSynthesisVoice | null; matchedGender: boolean } {
  if (!voices.length) return { voice: null, matchedGender: false };

  const langPrefix = isKannada ? "kn" : "en";
  const regionalVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(isKannada ? "kn" : "en-in")
  );
  const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pools = [regionalVoices, langVoices, voices];
  const genderRe = gender === "female" ? FEMALE_VOICE_RE : MALE_VOICE_RE;

  for (const pool of pools) {
    const exact = pool.find((v) => genderRe.test(v.name));
    if (exact) return { voice: exact, matchedGender: true };
  }

  // Fallback to first matching regional/language voice
  const fallback = regionalVoices[0] || langVoices[0] || voices[0] || null;
  return { voice: fallback, matchedGender: false };
}

interface VivaTurn {
  role: "tutor" | "student";
  text: string;
  status?: "understood" | "partial" | "needs_help";
  focusNote?: string;
}

export function speakText(
  text: string,
  rate = 1.0,
  isKannada = false,
  onEnd?: () => void,
  gender?: VoiceGender
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*#_`]/g, "").trim();
  if (!clean) return;

  const activeGender = gender || getSavedVoiceGender();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.rate = rate;
  utter.lang = isKannada ? "kn-IN" : "en-IN";

  const voices = window.speechSynthesis.getVoices();
  const { voice, matchedGender } = pickBestVoice(voices, isKannada, activeGender);
  if (voice) utter.voice = voice;

  // Apply gentle pitch tuning when OS only exposes a single voice for this language
  if (!matchedGender) {
    utter.pitch = activeGender === "female" ? 1.12 : 0.86;
  } else {
    utter.pitch = 1.0;
  }

  if (onEnd) utter.onend = onEnd;
  window.speechSynthesis.speak(utter);
}

export function TutorVoiceAssistant({
  topicId,
  subjectName,
  topicName,
  lessonSpeechText
}: {
  topicId: string;
  subjectName: string;
  topicName: string;
  lessonSpeechText: string;
}) {
  const isKannada = subjectName.toLowerCase().includes("kannada");
  const [rate, setRate] = useState<number>(1.0);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("female");
  const [speakingLesson, setSpeakingLesson] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  // Two-Way Voice Viva state
  const [vivaOpen, setVivaOpen] = useState(false);
  const [vivaTurns, setVivaTurns] = useState<VivaTurn[]>([]);
  const [vivaInput, setVivaInput] = useState("");
  const [vivaBusy, setVivaBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [lastStatus, setLastStatus] = useState<"understood" | "partial" | "needs_help" | null>(
    null
  );
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    setVoiceGender(getSavedVoiceGender());
    if (typeof window !== "undefined") {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          window.speechSynthesis.getVoices();
        };
      }
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      setSpeechSupported(Boolean(SR));
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  function handleChangeGender(nextGender: VoiceGender) {
    setVoiceGender(nextGender);
    setSavedVoiceGender(nextGender);
    if (speakingLesson && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingLesson(false);
    }
  }

  function handleToggleReadLesson() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingLesson) {
      window.speechSynthesis.cancel();
      setSpeakingLesson(false);
      return;
    }
    setSpeakingLesson(true);
    speakText(lessonSpeechText, rate, isKannada, () => setSpeakingLesson(false), voiceGender);
  }

  async function startVoiceViva() {
    setVivaOpen(true);
    if (vivaTurns.length > 0) return;
    setVivaBusy(true);
    try {
      const res = await fetch("/api/tutor/viva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic_id: topicId, action: "start" })
      });
      const data = await res.json();
      if (res.ok && data.tutor_reply) {
        setVivaTurns([{ role: "tutor", text: data.tutor_reply }]);
        if (autoSpeak) speakText(data.tutor_reply, rate, isKannada, undefined, voiceGender);
      }
    } finally {
      setVivaBusy(false);
    }
  }

  async function sendVivaResponse(spokenText?: string) {
    const answer = (spokenText ?? vivaInput).trim();
    if (!answer || vivaBusy) return;
    setVivaInput("");
    const lastTutorQ =
      [...vivaTurns].reverse().find((t) => t.role === "tutor")?.text ||
      `Explain ${topicName} in your own words.`;

    setVivaTurns((prev) => [...prev, { role: "student", text: answer }]);
    setVivaBusy(true);
    try {
      const res = await fetch("/api/tutor/viva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic_id: topicId,
          action: "respond",
          tutor_prompt: lastTutorQ,
          student_response: answer
        })
      });
      const data = await res.json();
      if (res.ok && data.tutor_reply) {
        const status = data.comprehension_status as "understood" | "partial" | "needs_help";
        setLastStatus(status);
        setVivaTurns((prev) => [
          ...prev,
          {
            role: "tutor",
            text: data.tutor_reply,
            status,
            focusNote: data.focus_note
          }
        ]);
        if (autoSpeak) speakText(data.tutor_reply, rate, isKannada, undefined, voiceGender);
      }
    } finally {
      setVivaBusy(false);
    }
  }

  function toggleMic() {
    if (typeof window === "undefined") return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;

    window.speechSynthesis?.cancel();
    const rec = new SR();
    rec.lang = isKannada ? "kn-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        setVivaInput(transcript.trim());
        sendVivaResponse(transcript.trim());
      }
    };

    recognitionRef.current = rec;
    rec.start();
  }

  const understoodCount = vivaTurns.filter((t) => t.status === "understood").length;
  const studentReplyCount = vivaTurns.filter((t) => t.role === "student").length;

  return (
    <section className="glass-card rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white/90 to-sky-50/60 p-4 space-y-3">
      {/* Top Voice Explanation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
            <Volume2 className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">
              AI Voice Tutor &amp; Interactive Viva ({isKannada ? "Kannada" : "Indian English"})
            </h3>
            <p className="text-[11px] text-slate-600">
              Listen in Female or Male voice while reading, or talk back-and-forth to verify
              understanding.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Female / Male Voice Toggle */}
          <div
            className="flex items-center rounded-xl bg-white/90 p-0.5 ring-1 ring-slate-200"
            role="group"
            aria-label="Tutor voice gender"
          >
            {(["female", "male"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleChangeGender(g)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold capitalize transition ${
                  voiceGender === g
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <UserRound className="h-3 w-3" />
                {g}
              </button>
            ))}
          </div>

          {/* Speed Selector */}
          <div className="flex items-center rounded-xl bg-white/90 p-0.5 ring-1 ring-slate-200">
            {[0.85, 1.0, 1.15].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRate(r)}
                className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                  rate === r ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {r}×
              </button>
            ))}
          </div>

          {/* Listen to Topic Explanation */}
          <button
            type="button"
            onClick={handleToggleReadLesson}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              speakingLesson
                ? "bg-rose-600 text-white shadow-sm"
                : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            {speakingLesson ? (
              <>
                <Square className="h-3.5 w-3.5" /> Stop Audio
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Listen to Topic
              </>
            )}
          </button>

          {/* Toggle Interactive Voice Viva */}
          <button
            type="button"
            onClick={() => (vivaOpen ? setVivaOpen(false) : startVoiceViva())}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              vivaOpen
                ? "bg-slate-900 text-white"
                : "bg-white text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            {vivaOpen ? "Hide Voice Viva" : "Start Voice Viva"}
          </button>
        </div>
      </div>

      {/* Expandable Live Two-Way Voice Viva */}
      {vivaOpen && (
        <div className="rounded-2xl border border-indigo-200/80 bg-white/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <span className="text-xs font-extrabold text-slate-900">
                Two-Way Voice Check — {topicName}
              </span>
              {studentReplyCount > 0 && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  Verified Understanding: {understoodCount}/{studentReplyCount}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAutoSpeak((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
            >
              {autoSpeak ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              {autoSpeak ? "Auto-Speak On" : "Auto-Speak Off"}
            </button>
          </div>

          {/* Conversation Transcript */}
          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {vivaTurns.map((turn, i) => (
              <div
                key={i}
                className={`rounded-2xl p-3 text-xs leading-relaxed ${
                  turn.role === "tutor"
                    ? "bg-indigo-50/80 text-slate-800 ring-1 ring-indigo-100"
                    : "ml-6 bg-slate-900 text-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                    {turn.role === "tutor" ? `AI Tutor (${voiceGender})` : "You (Spoken / Typed)"}
                  </span>
                  {turn.status && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        turn.status === "understood"
                          ? "bg-emerald-100 text-emerald-800"
                          : turn.status === "partial"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {turn.status === "understood" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <HelpCircle className="h-3 w-3" />
                      )}
                      {turn.status === "understood"
                        ? "Understood Clearly"
                        : turn.status === "partial"
                          ? "Partially Getting It"
                          : "Needs Clarification"}
                    </span>
                  )}
                </div>
                <p className="mt-1">{turn.text}</p>
                {turn.focusNote && (
                  <p className="mt-1.5 text-[11px] font-semibold text-indigo-700">
                    Focus check: {turn.focusNote}
                  </p>
                )}
              </div>
            ))}

            {vivaBusy && (
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI Tutor is checking your
                understanding...
              </div>
            )}
          </div>

          {/* Live Mic + Text Fallback Input */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {speechSupported && (
              <button
                type="button"
                disabled={vivaBusy}
                onClick={toggleMic}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  listening
                    ? "animate-pulse bg-rose-600 text-white shadow-sm"
                    : "bg-indigo-600 text-white hover:bg-indigo-700"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening ? "Listening... Tap to Stop" : "Speak Answer"}
              </button>
            )}

            <input
              type="text"
              value={vivaInput}
              onChange={(e) => setVivaInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  sendVivaResponse();
                }
              }}
              placeholder={
                speechSupported
                  ? "Or type your oral answer here..."
                  : "Type your answer (use Chrome/Edge for live voice mic)..."
              }
              className="glass-input flex-1 text-xs"
            />

            <button
              type="button"
              disabled={vivaBusy || !vivaInput.trim()}
              onClick={() => sendVivaResponse()}
              className="btn-primary py-2 text-xs"
            >
              <Send className="h-3.5 w-3.5" /> Reply
            </button>
          </div>

          {lastStatus && (
            <p className="text-[10px] text-slate-500">
              Live comprehension &amp; focus logs are automatically saved so students and parents
              can verify active learning.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
