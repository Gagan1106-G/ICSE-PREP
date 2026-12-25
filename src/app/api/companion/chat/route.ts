import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 30;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const message = String(body?.message || "").trim();
    const pagePath = String(body?.page_path || "/").trim();
    const contextLabel = String(body?.context_label || "ICSE Prep").trim();
    const avatarStyle = body?.avatar_style === "doll" ? "doll" : "robot";
    const distractionCount = Number(body?.distraction_count) || 0;

    if (!message) {
      return NextResponse.json({ error: "message is required" }, { status: 400 });
    }

    const companionName = avatarStyle === "doll" ? "Mira" : "Spark";
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        reply: `Hey ${profile.full_name || "friend"}! I'm ${companionName}. Stay focused on ${contextLabel}—try completing one 15-minute sprint right now and then take a 2-minute stretch!`
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are ${companionName}, a warm, cheerful, super-encouraging interactive ICSE Class 10 study companion (${
                avatarStyle === "doll" ? "cute friendly study doll" : "smart friendly study robot"
              }) talking directly to ${profile.full_name || "the student"}.

Current screen the student is on: ${contextLabel} (${pagePath})
Tab switches / distractions in this session: ${distractionCount}

Student just said: "${message}"

Respond in 2-3 short, lively, conversational sentences (under 55 words total):
- Match their mood (chat casually if they're chatting, motivate if they're tired, gently refocus if they got distracted).
- Give 1 concrete, actionable next step tailored to ${contextLabel} (like flipping 3 flashcards, checking 1 due mistake, or doing a 2-minute Voice Viva).
- Never use markdown headers or bullet lists; speak naturally so it sounds great read aloud.`
            }
          ]
        }
      ]
    });

    const reply = formatMathText(
      String(res.text || `You've got this! Let's focus on ${contextLabel} for the next 10 minutes.`).trim()
    );

    return NextResponse.json({ reply });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Companion could not reply";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
