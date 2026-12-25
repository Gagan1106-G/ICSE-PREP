"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import { speakText } from "@/components/TutorVoiceAssistant";

type AvatarStyle = "robot" | "doll";
type Mood = "happy" | "talking" | "alert" | "thinking";

interface ChatMsg {
  role: "buddy" | "student";
  text: string;
}

const AVATAR_KEY = "icse_companion_avatar";
const VOICE_KEY = "icse_companion_voice";

function getPageGreeting(pathname: string, studentName: string): { label: string; tip: string } {
  const first = studentName.split(" ")[0] || "friend";
  if (pathname.startsWith("/tutor/")) {
    return {
      label: "AI Tutor Lesson",
      tip: `Hey ${first}! Try tapping "Listen to Topic" or flipping 3 marks-wise Flashcards here—I'll cheer you on!`
    };
  }
  if (pathname === "/tutor") {
    return {
      label: "AI Tutor Hub",
      tip: `Hi ${first}! Pick a weak topic to boost your mastery score, or test yourself with a 2-minute Voice Viva.`
    };
  }
  if (pathname.startsWith("/exam-centre/model-papers")) {
    return {
      label: "Model Papers",
      tip: `Ready for board practice, ${first}? Try a Medium paper first, then level up to Hard for 95%+ confidence!`
    };
  }
  if (pathname.startsWith("/exam-centre/tests/")) {
    return {
      label: "Timed Board Test",
      tip: `Exam focus mode ON! Stay on this tab, show your working steps clearly, and watch the timer—you've got this!`
    };
  }
  if (pathname.startsWith("/extras/roadmap")) {
    return {
      label: "Subject Roadmap",
      tip: `Smart move checking your Roadmap, ${first}! Knock out Stage 1 High-Weightage chapters first for the fastest mark jump.`
    };
  }
  if (pathname.startsWith("/extras/planner")) {
    return {
      label: "Study Planner",
      tip: `Pick one particular subject to build a focused sprint—small daily checkmarks beat last-minute cramming!`
    };
  }
  if (pathname.startsWith("/extras/revision")) {
    return {
      label: "One-Page Revision",
      tip: `Awesome! Focus on the green CISCE underlined keywords and 1M–4M blueprint box before printing.`
    };
  }
  if (pathname.startsWith("/extras/handwritten")) {
    return {
      label: "Handwritten OCR Grader",
      tip: `Snap a bright, steady photo of your notebook answer—let's see how many CISCE step marks you score!`
    };
  }
  if (pathname.startsWith("/extras/drills")) {
    return {
      label: "Diagram & Map Drills",
      tip: `Diagrams & maps are easy full marks! Check the CISCE labeling rule before locking in your pins.`
    };
  }
  if (pathname === "/extras") {
    return {
      label: "Mistake Notebook",
      tip: `Fixing even 2 due mistakes today protects real board marks tomorrow. Try the recall box before revealing!`
    };
  }
  return {
    label: "ICSE Dashboard",
    tip: `Hey ${first}! Ready for a focused 20-minute ICSE study sprint? Tap me anytime to chat or ask what to study next!`
  };
}

function CompanionAvatarSVG({ style, mood }: { style: AvatarStyle; mood: Mood }) {
  const isAlert = mood === "alert";
  const isTalking = mood === "talking";

  if (style === "doll") {
    return (
      <svg viewBox="0 0 80 80" className="h-12 w-12 drop-shadow-sm" aria-hidden="true">
        {/* Cute Study Doll ("Mira") */}
        <circle cx="40" cy="42" r="28" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2.5" />
        {/* Hair & Ribbon */}
        <path d="M14,38 C14,16 66,16 66,38 C60,26 20,26 14,38 Z" fill="#4f46e5" />
        <circle cx="56" cy="18" r="6" fill="#ec4899" />
        <circle cx="62" cy="22" r="4.5" fill="#f472b6" />
        {/* Eyes */}
        <circle cx="30" cy="43" r="3.6" fill="#1e293b" />
        <circle cx="50" cy="43" r="3.6" fill="#1e293b" />
        <circle cx="31.2" cy="41.8" r="1.2" fill="#ffffff" />
        <circle cx="51.2" cy="41.8" r="1.2" fill="#ffffff" />
        {/* Rosy cheeks */}
        <ellipse cx="23" cy="50" rx="4" ry="2.2" fill="#fda4af" opacity="0.75" />
        <ellipse cx="57" cy="50" rx="4" ry="2.2" fill="#fda4af" opacity="0.75" />
        {/* Mouth */}
        {isAlert ? (
          <ellipse cx="40" cy="55" rx="3.5" ry="4" fill="#e11d48" />
        ) : isTalking ? (
          <ellipse cx="40" cy="54" rx="5.5" ry="3.8" fill="#ec4899" />
        ) : (
          <path d="M33,53 Q40,60 47,53" fill="none" stroke="#be185d" strokeWidth="2.5" strokeLinecap="round" />
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 80 80" className="h-12 w-12 drop-shadow-sm" aria-hidden="true">
      {/* Smart Study Robot ("Spark") */}
      <line x1="40" y1="8" x2="40" y2="18" stroke="#6366f1" strokeWidth="3" strokeLinecap="round" />
      <circle
        cx="40"
        cy="8"
        r="4.5"
        fill={isAlert ? "#f43f5e" : isTalking ? "#10b981" : "#38bdf8"}
      />
      {/* Head */}
      <rect x="14" y="18" width="52" height="46" rx="16" fill="#eef2ff" stroke="#4f46e5" strokeWidth="2.8" />
      {/* Visor */}
      <rect x="21" y="27" width="38" height="22" rx="9" fill="#0f172a" />
      {/* LED Eyes */}
      <circle cx="32" cy="38" r="4" fill={isAlert ? "#fb7185" : "#38bdf8"} />
      <circle cx="48" cy="38" r="4" fill={isAlert ? "#fb7185" : "#38bdf8"} />
      {/* Mouth / Voice Bar */}
      {isTalking ? (
        <g stroke="#10b981" strokeWidth="2.5" strokeLinecap="round">
          <line x1="30" y1="56" x2="30" y2="59" />
          <line x1="35" y1="54" x2="35" y2="60" />
          <line x1="40" y1="53" x2="40" y2="61" />
          <line x1="45" y1="54" x2="45" y2="60" />
          <line x1="50" y1="56" x2="50" y2="59" />
        </g>
      ) : isAlert ? (
        <path d="M33,58 Q40,54 47,58" fill="none" stroke="#e11d48" strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <path d="M32,56 Q40,61 48,56" fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function StudyCompanionWidget({ studentName }: { studentName: string }) {
  const pathname = usePathname() || "/";
  const [avatar, setAvatar] = useState<AvatarStyle>("robot");
  const [voiceOn, setVoiceOn] = useState<boolean>(true);
  const [open, setOpen] = useState<boolean>(false);
  const [bubbleText, setBubbleText] = useState<string>("");
  const [showBubble, setShowBubble] = useState<boolean>(false);
  const [mood, setMood] = useState<Mood>("happy");
  const [distractionCount, setDistractionCount] = useState<number>(0);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const [listening, setListening] = useState<boolean>(false);
  const recRef = useRef<any>(null);

  const buddyName = avatar === "doll" ? "Mira" : "Spark";
  const pageCtx = getPageGreeting(pathname, studentName);

  // Load saved avatar & voice preference
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedAv = window.localStorage.getItem(AVATAR_KEY);
    if (savedAv === "doll" || savedAv === "robot") setAvatar(savedAv);
    const savedV = window.localStorage.getItem(VOICE_KEY);
    if (savedV === "off") setVoiceOn(false);
  }, []);

  // React gently whenever the student opens a new page
  useEffect(() => {
    if (pathname.startsWith("/login") || pathname.startsWith("/extras/parent")) return;
    const ctx = getPageGreeting(pathname, studentName);
    setBubbleText(ctx.tip);
    setShowBubble(true);
    setMood("happy");
    const timer = window.setTimeout(() => setShowBubble(false), 9000);
    return () => window.clearTimeout(timer);
  }, [pathname, studentName]);

  // React live to FocusMonitor distraction / idle / session events!
  useEffect(() => {
    function onFocusEvent(e: Event) {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      if (typeof detail.tabSwitches === "number") {
        setDistractionCount(detail.tabSwitches);
      }
      if (detail.type === "returned_focus") {
        const msg = `Welcome back! You were away for ${detail.awaySeconds}s (tab switch #${detail.tabSwitches}). Let's lock in for 10 focused minutes on ${detail.label}!`;
        setMood("alert");
        setBubbleText(msg);
        setShowBubble(true);
        if (voiceOn) {
          setMood("talking");
          speakText(msg, 1.0, false, () => setMood("happy"));
        }
      } else if (detail.type === "idle_warning") {
        const msg = `Hey! Still there? Take a deep breath and let's finish one small step in ${detail.label} together!`;
        setMood("alert");
        setBubbleText(msg);
        setShowBubble(true);
        if (voiceOn) {
          setMood("talking");
          speakText(msg, 1.0, false, () => setMood("happy"));
        }
      }
    }
    window.addEventListener("icse-focus-event", onFocusEvent);
    return () => window.removeEventListener("icse-focus-event", onFocusEvent);
  }, [voiceOn]);

  function toggleAvatar() {
    const next: AvatarStyle = avatar === "robot" ? "doll" : "robot";
    setAvatar(next);
    if (typeof window !== "undefined") window.localStorage.setItem(AVATAR_KEY, next);
  }

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOICE_KEY, next ? "on" : "off");
      if (!next && "speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  }

  async function sendChat(textOverride?: string) {
    const msg = (textOverride ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "student", text: msg }]);
    setSending(true);
    setMood("thinking");
    try {
      const res = await fetch("/api/companion/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          page_path: pathname,
          context_label: pageCtx.label,
          avatar_style: avatar,
          distraction_count: distractionCount
        })
      });
      const data = await res.json();
      const reply = data.reply || "You've got this! Let's focus on one small step right now.";
      setMessages((prev) => [...prev, { role: "buddy", text: reply }]);
      if (voiceOn) {
        setMood("talking");
        speakText(reply, 1.0, false, () => setMood("happy"));
      } else {
        setMood("happy");
      }
    } catch {
      setMood("happy");
    } finally {
      setSending(false);
    }
  }

  function toggleMic() {
    if (typeof window === "undefined") return;
    if (listening) {
      try {
        recRef.current?.stop();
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
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev: any) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || "";
      if (spoken.trim()) {
        setOpen(true);
        sendChat(spoken.trim());
      }
    };
    recRef.current = rec;
    rec.start();
  }

  if (pathname.startsWith("/login")) return null;

  return (
    <div className="no-print fixed bottom-20 right-4 z-40 flex flex-col items-end gap-2 md:bottom-5 md:right-5">
      {/* Expandable Interactive Companion Chat Drawer */}
      {open && (
        <div className="w-[320px] sm:w-[350px] overflow-hidden rounded-3xl border border-indigo-200/80 bg-white/95 shadow-2xl backdrop-blur-xl animate-fade-in-up">
          <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-brand-600 to-indigo-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <div>
                <p className="text-xs font-extrabold">
                  {buddyName} — Your ICSE Study {avatar === "doll" ? "Doll" : "Robot"}
                </p>
                <p className="text-[10px] text-indigo-100">
                  Watching: {pageCtx.label}
                  {distractionCount > 0 ? ` • ${distractionCount} tab switch(es)` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleAvatar}
                className="rounded-lg bg-white/15 px-2 py-1 text-[10px] font-bold hover:bg-white/25"
                title="Switch between Study Robot and Study Doll"
              >
                {avatar === "robot" ? "Switch to Doll" : "Switch to Robot"}
              </button>
              <button
                type="button"
                onClick={toggleVoice}
                className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                title={voiceOn ? "Mute companion voice" : "Enable companion voice"}
              >
                {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                aria-label="Close companion"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-64 space-y-2.5 overflow-y-auto p-3.5">
            <div className="rounded-2xl bg-indigo-50/85 p-3 text-xs leading-relaxed text-slate-800">
              {pageCtx.tip}
            </div>

            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                  m.role === "student"
                    ? "ml-6 bg-slate-900 text-white"
                    : "mr-6 bg-indigo-50 text-slate-800 ring-1 ring-indigo-100"
                }`}
              >
                {m.text}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {buddyName} is thinking...
              </div>
            )}
          </div>

          {/* Quick Interactive Chips */}
          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2">
            {[
              "What should I do next?",
              "I feel distracted",
              "Motivate me!",
              "Give me a 2-min tip"
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => sendChat(chip)}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input + Voice Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendChat();
            }}
            className="flex items-center gap-1.5 border-t border-slate-100 p-2.5"
          >
            <button
              type="button"
              onClick={toggleMic}
              className={`rounded-xl p-2 transition ${
                listening
                  ? "animate-pulse bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
              }`}
              title="Talk to your study companion"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Chat casually with ${buddyName}...`}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-brand-400 focus:bg-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-xl bg-brand-600 p-2 text-white hover:bg-brand-700 disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Proactive Speech Bubble (when drawer closed) */}
      {!open && showBubble && bubbleText && (
        <div
          className={`max-w-[260px] rounded-2xl border p-3 text-xs shadow-lg backdrop-blur-md transition animate-fade-in-up ${
            mood === "alert"
              ? "border-rose-200 bg-rose-50/95 text-rose-950"
              : "border-indigo-200 bg-white/95 text-slate-800"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="leading-relaxed">{bubbleText}</p>
            <button
              type="button"
              onClick={() => setShowBubble(false)}
              className="shrink-0 text-slate-400 hover:text-slate-600"
              aria-label="Dismiss tip"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Interactive Robot / Doll Avatar Button */}
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setShowBubble(false);
        }}
        className={`group relative flex items-center gap-2 rounded-full border-2 bg-white/95 p-1.5 pr-3.5 shadow-xl backdrop-blur-md transition-all hover:scale-105 ${
          mood === "alert"
            ? "border-rose-400 ring-4 ring-rose-100"
            : "border-brand-300 ring-4 ring-brand-100/70"
        }`}
        title={`Chat with ${buddyName} (${avatar})`}
      >
        <CompanionAvatarSVG style={avatar} mood={mood} />
        <div className="text-left">
          <p className="flex items-center gap-1 text-xs font-extrabold text-slate-900">
            {buddyName}
            <MessageCircle className="h-3 w-3 text-brand-600" />
          </p>
          <p className="text-[10px] font-semibold text-slate-500">
            {open ? "Tap to minimize" : "Ask or chat!"}
          </p>
        </div>
      </button>
    </div>
  );
}
