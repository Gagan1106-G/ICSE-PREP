# ICSE Class 10 Board Exam Prep — Complete Full-Stack Suite (v3.0.0)

A full-stack, PostgreSQL-backed ICSE Class 10 Board Exam preparation web application covering all **10 ICSE Class 10 subjects** (`Physics`, `Chemistry`, `Biology`, `Mathematics`, `Computer Applications`, `English Language`, `English Literature`, `History & Civics`, `Geography`, and `Kannada`).

Built with **Next.js 14.2.35 (App Router)**, **TypeScript**, **Tailwind CSS** (Light & Dark Mode), **PostgreSQL (`pg`)**, local file storage (`./storage/`), **Gemini API**, **YouTube Data API v3**, and **Installable PWA** support.

---

## Core Features

1. **Ask AI Study Chatbot (`/chat`)** — Dedicated ChatGPT/Gemini-style ICSE doubt solver with saved PostgreSQL conversation threads, 10-subject selector, 4 study modes (*Explain Simply*, *CISCE Board Answer*, *Step-by-Step Numericals*, *Quick Revision*), photo/PDF question upload, voice mic input, and Female/Male voice read-aloud.
2. **AI Voice Tutor & 1M–4M Flashcards (`/tutor`)** — 0–100% diagnostic mastery loop, Female & Male Indian-accent voice tutor (`en-IN` / `kn-IN`) with speed controls, Two-Way Voice Viva, 1M/2M/3M/4M marks-wise CISCE flashcards, and safe curated YouTube videos with exact timestamp jumps.
3. **Exam Centre, Model Papers & Timed Tests (`/exam-centre`)** — Real CISCE pattern analysis, Easy/Medium/Hard Model Papers, countdown Timed Tests with step-wise AI grading, mark disputes, and detailed attempt reports.
4. **Revision & Planning Suite (`/extras`)**:
   - **Mistake Notebook (`/extras`)** with Recoverable Marks KPI, 1/3/7/21-day spaced repetition, active-recall practice, and Listen Aloud.
   - **Subject Mastery Roadmap (`/extras/roadmap`)** with 4-phase board mastery paths per subject.
   - **Per-Subject Study Planner (`/extras/planner`)** for 7/14/21-day single-subject or multi-subject plans.
   - **One-Page Revision Sheets (`/extras/revision`)** with **Print Sheet** and **Print Complete Subject Pack** (clean white-paper print even in Dark Mode).
   - **Handwritten Answer Sheet OCR Grader (`/extras/handwritten`)** — upload photos/PDFs of handwritten answers for step-wise CISCE marking.
   - **Diagram & Map Labeling Drills (`/extras/drills`)** — 8 built-in ICSE drills (India Rivers/Passes, India Soils/Winds/Minerals, Convex Lens, DC Motor, Nephron, Human Heart, Haber's Process, Contact Process) + **AI Custom Diagram/Map Drill Generator**.
5. **Live Parent Focus Monitor & Interactive Study Companion**:
   - **Live Focus Monitor (`FocusMonitorClient`)** tracks study start, tab switches, 3+ minute inactivity, and study mode exit — displaying a live bottom-left focus pill and streaming events to **Parent Live Monitor (`/extras/parent`)** with a real-time **Studying Now / Distracted / Offline** status banner plus optional **Telegram Bot** and **Email (Gmail SMTP / Resend)** alerts.
   - **Interactive Study Companion (`Spark` Robot / `Mira` Doll)** — floating animated buddy that gives contextual tips, gentle focus nudges, and quick casual/study chat.
6. **Light Mode & Dark Mode** — Persistent Sun/Moon toggle in the header with full frosted-glass dark styling and automatic white-paper print reset.

---

## Quick Setup (Windows PowerShell)

1. **Install dependencies:**
   ```powershell
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in `DATABASE_URL` and `GEMINI_API_KEY` (plus optional `YOUTUBE_API_KEY`, `TELEGRAM_BOT_TOKEN`, and `SMTP_*` / `RESEND_API_KEY` for Parent Alerts).
3. **Run all 10 PostgreSQL migrations (`001`–`010`):**
   ```powershell
   Get-ChildItem .\db\migrations\*.sql | Sort-Object Name | ForEach-Object {
     psql "$env:DATABASE_URL" -f $_.FullName
   }
   ```
   *(Or run `psql -U postgres -d icse_prep -f .\db\migrations\001_phase1_postgres.sql` through `010_final_ai_chat.sql` in order.)*
4. **Start the app:**
   ```powershell
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
