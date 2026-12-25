"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Camera,
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  X
} from "lucide-react";
import type { Subject } from "@/types/database";
import { speakText } from "@/components/TutorVoiceAssistant";

const MODES = [
  { id: "explain", label: "Explain Concept" },
  { id: "quick_revision", label: "60s Quick Revision" },
  { id: "step_by_step", label: "Solve Step-by-Step" },
  { id: "board_keywords", label: "CISCE Keywords" }
] as const;

const STARTER_PROMPTS = [
  "Explain Total Internal Reflection & Critical Angle with 2 board examples",
  "Give me a 60-second revision of Electrolysis & Selective Discharge of Ions",
  "Solve a 3-mark ICSE Quadratic Equation word problem step-by-step",
  "What are the must-write CISCE keywords for Mitosis vs Meiosis?"
];

export function AiChatClient({
  subjects,
  initialThreads
}: {
  subjects: Subject[];
  initialThreads: any[];
}) {
  const [threads, setThreads] = useState<any[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    initialThreads[0]?.id || null
  );
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [subjectId, setSubjectId] = useState<string>("");
  const [mode, setMode] = useState<string>("explain");
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const recRef = useRef<any>(null);

  const activeSubject = subjects.find((s) => s.id === subjectId);
  const isKannada = Boolean(activeSubject?.slug === "kannada");

  useEffect(() => {
    let active = true;
    async function loadMessages() {
      if (!activeThreadId) {
        setMessages([]);
        return;
      }
      setLoadingMsgs(true);
      try {
        const res = await fetch(`/api/chat?threadId=${encodeURIComponent(activeThreadId)}`);
        const data = await res.json();
        if (active && res.ok) {
          setMessages(Array.isArray(data.messages) ? data.messages : []);
        }
      } finally {
        if (active) setLoadingMsgs(false);
      }
    }
    loadMessages();
    return () => {
      active = false;
    };
  }, [activeThreadId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  function startNewChat() {
    setActiveThreadId(null);
    setMessages([]);
    setInput("");
    setFile(null);
    setError(null);
  }

  async function handleDeleteThread(id: string) {
    const res = await fetch(`/api/chat?threadId=${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (res.ok) {
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) {
        setActiveThreadId(null);
        setMessages([]);
      }
    }
  }

  async function handleSend(promptOverride?: string) {
    const text = (promptOverride ?? input).trim();
    if ((!text && !file) || sending) return;
    setSending(true);
    setError(null);

    const optimisticUser = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: text || `Explain attached file: ${file?.name}`,
      attachment_name: file?.name || ""
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput("");

    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        if (activeThreadId) fd.append("thread_id", activeThreadId);
        if (subjectId) fd.append("subject_id", subjectId);
        fd.append("mode", mode);
        fd.append("message", text);
        fd.append("file", file);
        res = await fetch("/api/chat", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            thread_id: activeThreadId || undefined,
            subject_id: subjectId || undefined,
            mode,
            message: text
          })
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not get AI response");

      setFile(null);
      if (data.thread) {
        setActiveThreadId(data.thread.id);
        setThreads((prev) => [data.thread, ...prev.filter((t) => t.id !== data.thread.id)]);
      }
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        data.user_message,
        data.assistant_message
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setSending(false);
    }
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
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
    const rec = new SR();
    rec.lang = isKannada ? "kn-IN" : "en-IN";
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev: any) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || "";
      if (spoken.trim()) setInput((prev) => (prev ? `${prev} ${spoken.trim()}` : spoken.trim()));
    };
    recRef.current = rec;
    rec.start();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      {/* Left Sidebar: Saved Chat Threads */}
      <aside className="glass-card flex flex-col rounded-3xl p-4 space-y-3 lg:h-[72vh]">
        <button
          type="button"
          onClick={startNewChat}
          className="btn-primary w-full justify-center py-2.5 text-xs"
        >
          <MessageSquarePlus className="h-4 w-4" /> New Study Chat
        </button>

        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Saved Chats ({threads.length})
        </p>

        <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
          {threads.length === 0 ? (
            <p className="rounded-xl bg-slate-50/80 p-3 text-[11px] text-slate-500">
              Your study conversations save here automatically so you can revisit any explanation
              anytime.
            </p>
          ) : (
            threads.map((t) => {
              const active = t.id === activeThreadId;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center justify-between gap-1 rounded-xl px-3 py-2 text-xs transition ${
                    active
                      ? "bg-brand-600 text-white shadow-sm"
                      : "bg-white/75 text-slate-700 ring-1 ring-slate-200/70 hover:bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveThreadId(t.id);
                      if (t.subject_id) setSubjectId(t.subject_id);
                      if (t.mode) setMode(t.mode);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate font-bold">{t.title}</p>
                    <p
                      className={`truncate text-[10px] ${
                        active ? "text-indigo-100" : "text-slate-400"
                      }`}
                    >
                      {t.subject_name || "All ICSE Subjects"}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(t.id)}
                    className={`shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100 ${
                      active ? "hover:bg-white/20" : "hover:bg-rose-50 hover:text-rose-600"
                    }`}
                    title="Delete chat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <section className="glass-card flex flex-col overflow-hidden rounded-3xl lg:h-[72vh]">
        {/* Top Controls: Subject + Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-white/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="glass-input w-auto py-1.5 text-xs font-bold"
            >
              <option value="">All 10 ICSE Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                    mode === m.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
            Stay Focused • Zero Tab Switching
          </span>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {loadingMsgs ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white shadow-glow">
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Ask Anything — Any ICSE Class 10 Topic or Revision
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Get instant explanations, 60-second revision notes, step-by-step numericals, or
                  upload a photo of a textbook question right here without leaving your study tab.
                </p>
              </div>
              <div className="grid gap-2 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => handleSend(sp)}
                    className="rounded-2xl bg-white/85 p-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80 transition hover:bg-brand-50 hover:text-brand-800 hover:ring-brand-200"
                  >
                    <Sparkles className="mb-1 h-3.5 w-3.5 text-brand-600" />
                    {sp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <div
                  key={m.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-3xl px-4 py-3 text-xs leading-relaxed sm:max-w-[78%] ${
                      isUser
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-white/95 text-slate-800 ring-1 ring-slate-200/80 shadow-sm"
                    }`}
                  >
                    {m.attachment_name && (
                      <p className="mb-1.5 inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                        <Camera className="h-3 w-3" /> {m.attachment_name}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {!isUser && (
                      <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => speakText(m.content, 1.0, isKannada)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <Volume2 className="h-3 w-3" /> Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.content)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-bold text-slate-700 hover:bg-slate-200"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                        <span className="ml-auto text-[10px] text-slate-400">AI practice</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
              <Loader2 className="h-4 w-4 animate-spin" /> Writing your ICSE board explanation...
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-slate-200/70 bg-white/75 p-3 space-y-2"
        >
          {file && (
            <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-3 py-1.5 text-xs text-indigo-900">
              <span className="truncate font-semibold">Attached: {file.name}</span>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="text-indigo-600 hover:text-indigo-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
              title="Attach question photo or PDF"
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <Camera className="h-4 w-4" />
            </label>

            <button
              type="button"
              onClick={toggleMic}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                listening
                  ? "animate-pulse bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
              }`}
              title="Speak your question"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask any ICSE ${activeSubject?.name || "Class 10"} topic, formula, or quick revision...`}
              className="glass-input flex-1 text-xs sm:text-sm"
            />

            <button
              type="submit"
              disabled={sending || (!input.trim() && !file)}
              className="btn-primary h-10 shrink-0 px-4 text-xs"
            >
              <Send className="h-4 w-4" /> Ask
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
