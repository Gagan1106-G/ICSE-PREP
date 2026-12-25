import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { readStorageFile, saveStorageFile } from "@/lib/storage";
import { PdfDiagramCropper } from "@/lib/pdfCrop";
import {
  evaluateQuestionAutoVerification,
  normalizeStepMarks
} from "@/lib/validation";
import {
  embedText,
  extractPupilPerformanceFromPdf,
  extractQuestionsFromPaperPdf,
  extractSyllabusFromPdf
} from "@/lib/gemini";

export const maxDuration = 180;

const VALID_Q_TYPES = new Set([
  "mcq",
  "short_answer",
  "numerical",
  "diagram",
  "give_reason",
  "structured",
  "assertion_reason"
]);

function normalizeQuestionKey(qNum: string): string {
  return qNum.toLowerCase().replace(/\s+/g, "").replace(/^q\.?/, "");
}

function cleanLabel(value: string | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

export async function POST(
  _request: Request,
  { params }: { params: { docId: string } }
) {
  const { docId } = params;

  try {
    await requireAdmin();

    const doc = await queryOne<{
      id: string;
      subject_id: string;
      doc_type: string;
      exam_year: number;
      storage_path: string;
      subject_name: string;
    }>(
      `select d.*, s.name as subject_name
       from public.documents d
       join public.subjects s on s.id = d.subject_id
       where d.id = $1`,
      [docId]
    );

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    await query(
      `update public.documents
       set extraction_status = 'extracting', extraction_error = null, updated_at = now()
       where id = $1`,
      [docId]
    );

    const fileBuffer = await readStorageFile("official-pdfs", doc.storage_path);
    const pdfBase64 = fileBuffer.toString("base64");
    const subjectName = doc.subject_name || "Physics";

    if (doc.doc_type === "syllabus") {
      const chapters = await extractSyllabusFromPdf(pdfBase64, subjectName);

      for (let i = 0; i < chapters.length; i++) {
        const ch = chapters[i];
        const savedChapter = await queryOne<{ id: string }>(
          `insert into public.chapters
            (subject_id, syllabus_doc_id, chapter_number, name, official_notes, review_status, sort_order)
           values ($1, $2, $3, $4, $5, 'draft', $6)
           on conflict (subject_id, chapter_number)
           do update set name = excluded.name, official_notes = excluded.official_notes, syllabus_doc_id = excluded.syllabus_doc_id
           returning id`,
          [
            doc.subject_id,
            doc.id,
            ch.chapter_number || i + 1,
            ch.name,
            ch.official_notes || null,
            i + 1
          ]
        );
        if (!savedChapter) continue;

        for (let j = 0; j < ch.topics.length; j++) {
          const tp = ch.topics[j];
          const savedTopic = await queryOne<{ id: string }>(
            `insert into public.topics
              (chapter_id, name, subtopics, learning_outcomes, review_status, sort_order)
             values ($1, $2, $3::jsonb, $4, 'draft', $5)
             on conflict (chapter_id, name)
             do update set subtopics = excluded.subtopics, learning_outcomes = excluded.learning_outcomes
             returning id`,
            [
              savedChapter.id,
              tp.name,
              JSON.stringify(tp.subtopics ?? []),
              tp.learning_outcomes || null,
              j + 1
            ]
          );

          const chunkText = `Chapter ${ch.chapter_number}: ${ch.name} — Topic: ${tp.name}. Subtopics: ${(tp.subtopics || []).join(", ")}. Outcomes: ${tp.learning_outcomes || ""}`;
          const embedding = await embedText(chunkText);
          await query(
            `insert into public.document_chunks
              (document_id, chapter_id, topic_id, chunk_type, content, embedding_json)
             values ($1, $2, $3, 'syllabus', $4, $5::jsonb)`,
            [
              doc.id,
              savedChapter.id,
              savedTopic?.id ?? null,
              chunkText,
              embedding ? JSON.stringify(embedding) : null
            ]
          );
        }
      }

      await query(
        `update public.documents set extraction_status = 'needs_review', updated_at = now() where id = $1`,
        [docId]
      );

      return NextResponse.json({ status: "needs_review", extracted_chapters: chapters.length });
    }

    if (doc.doc_type === "board_paper" || doc.doc_type === "specimen_paper") {
      const chapters = await query<{ id: string; chapter_number: number; name: string }>(
        `select id, chapter_number, name from public.chapters where subject_id = $1 order by sort_order asc`,
        [doc.subject_id]
      );
      const topics = await query<{ id: string; chapter_id: string; name: string }>(
        `select t.id, t.chapter_id, t.name
         from public.topics t
         join public.chapters c on c.id = t.chapter_id
         where c.subject_id = $1
         order by t.sort_order asc`,
        [doc.subject_id]
      );

      const taxonomy = chapters.map((c) => ({
        chapter: c.name,
        topics: topics.filter((t) => t.chapter_id === c.id).map((t) => t.name)
      }));

      const result = await extractQuestionsFromPaperPdf(pdfBase64, {
        subjectName,
        docType: doc.doc_type,
        examYear: doc.exam_year,
        taxonomy
      });

      const chapterLookup = new Map<string, { id: string; topics: Map<string, string> }>();
      let nextChapterNumber =
        chapters.reduce((max, c) => Math.max(max, Number(c.chapter_number) || 0), 0) + 1;

      for (const c of chapters) {
        const tMap = new Map<string, string>();
        for (const t of topics.filter((x) => x.chapter_id === c.id)) {
          tMap.set(t.name.toLowerCase(), t.id);
        }
        chapterLookup.set(c.name.toLowerCase(), { id: c.id, topics: tMap });
      }

      async function ensureChapterAndTopic(
        rawChapterName: string,
        rawTopicName: string
      ): Promise<{ chapterId: string | null; topicId: string | null }> {
        const chName = cleanLabel(rawChapterName);
        const tpName = cleanLabel(rawTopicName);
        if (!chName) return { chapterId: null, topicId: null };

        const chKey = chName.toLowerCase();
        let entry = chapterLookup.get(chKey);

        if (!entry) {
          // Try fuzzy/substring match against existing chapters first
          for (const [existingKey, existingVal] of chapterLookup.entries()) {
            if (existingKey.includes(chKey) || chKey.includes(existingKey)) {
              entry = existingVal;
              break;
            }
          }
        }

        if (!entry) {
          const insertedChapter = await queryOne<{ id: string }>(
            `insert into public.chapters
              (subject_id, chapter_number, name, official_notes, review_status, sort_order)
             values ($1, $2, $3, 'Auto-identified from question paper', 'published', $4)
             on conflict (subject_id, chapter_number)
             do update set name = public.chapters.name
             returning id`,
            [doc!.subject_id, nextChapterNumber, chName, nextChapterNumber]
          );
          nextChapterNumber += 1;
          if (insertedChapter) {
            entry = { id: insertedChapter.id, topics: new Map<string, string>() };
            chapterLookup.set(chKey, entry);
          }
        }

        if (!entry) return { chapterId: null, topicId: null };

        let topicId: string | null = null;
        if (tpName) {
          const tpKey = tpName.toLowerCase();
          topicId = entry.topics.get(tpKey) ?? null;

          if (!topicId) {
            const insertedTopic = await queryOne<{ id: string }>(
              `insert into public.topics
                (chapter_id, name, subtopics, learning_outcomes, review_status, sort_order)
               values ($1, $2, '[]'::jsonb, 'Auto-identified from question paper', 'published', $3)
               on conflict (chapter_id, name)
               do update set name = excluded.name
               returning id`,
              [entry.id, tpName, entry.topics.size + 1]
            );
            if (insertedTopic) {
              topicId = insertedTopic.id;
              entry.topics.set(tpKey, topicId);
            }
          }
        }

        return { chapterId: entry.id, topicId };
      }

      await query(
        `delete from public.questions where document_id = $1 and review_status in ('draft', 'in_review')`,
        [doc.id]
      );

      const cropper = new PdfDiagramCropper(fileBuffer);
      const extracted = result.questions ?? [];

      let autoVerifiedCount = 0;
      let needsAttentionCount = 0;
      let diagramsCroppedCount = 0;
      let solutionsGeneratedCount = 0;
      let topicsIdentifiedCount = 0;
      let extractedMarksSum = 0;

      for (let idx = 0; idx < extracted.length; idx++) {
        const q = extracted[idx];
        const { chapterId, topicId } = await ensureChapterAndTopic(
          q.suggested_chapter_name,
          q.suggested_topic_name
        );
        if (chapterId && topicId) topicsIdentifiedCount++;

        const safeType = VALID_Q_TYPES.has(q.question_type) ? q.question_type : "short_answer";
        const qMarks = Number(q.marks) > 0 ? Number(q.marks) : 1;
        extractedMarksSum += qMarks;

        // 1. Auto-crop diagram directly from original PDF when bounding box is present
        const diagramPaths: string[] = [];
        const hasDiagram = Boolean(q.has_diagram);
        const bbox =
          Array.isArray(q.diagram_box_2d) && q.diagram_box_2d.length === 4
            ? q.diagram_box_2d
            : null;

        if (hasDiagram && bbox && q.page_number > 0) {
          const croppedBuf = await cropper.cropDiagram(q.page_number, bbox);
          if (croppedBuf) {
            const safeQNum = (q.question_number || String(idx + 1)).replace(/[^a-zA-Z0-9_-]/g, "_");
            const relPath = `questions/${doc.id}/q_${safeQNum}_p${q.page_number}_${Date.now()}.png`;
            const savedPath = await saveStorageFile("question-diagrams", relPath, croppedBuf);
            diagramPaths.push(savedPath);
            diagramsCroppedCount++;
          }
        }

        // 2. Normalize automatic step-wise ICSE board-grade AI practice solution to match exact marks
        const steps = normalizeStepMarks(q.draft_marking_scheme_steps, qMarks);
        const correctAnswer = (q.draft_answer || "").trim() || null;
        const hasSolution = steps.length > 0 || Boolean(correctAnswer);
        if (hasSolution) solutionsGeneratedCount++;

        // 3. Deterministic auto-verification check
        const verification = evaluateQuestionAutoVerification({
          question_text: q.question_text || "",
          marks: qMarks,
          chapter_id: chapterId,
          has_syllabus: true,
          has_diagram: hasDiagram,
          diagram_cropped: diagramPaths.length > 0,
          marking_scheme_steps: steps,
          correct_answer: correctAnswer
        });

        if (verification.auto_verified) autoVerifiedCount++;
        else needsAttentionCount++;

        await query(
          `insert into public.questions
            (document_id, subject_id, chapter_id, topic_id, content_origin, exam_year, section,
             question_number, page_number, question_text, diagram_paths, has_diagram, diagram_bbox,
             marks, question_type, is_competency_based, options, correct_answer,
             marking_scheme_steps, solution_origin, validation_flags, auto_verified,
             review_status, sort_order)
           values ($1,$2,$3,$4,'official',$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16::jsonb,$17,$18::jsonb,$19,$20::jsonb,$21,$22,$23)`,
          [
            doc.id,
            doc.subject_id,
            chapterId,
            topicId,
            doc.exam_year,
            q.section || "Section A",
            q.question_number || String(idx + 1),
            q.page_number || null,
            q.question_text,
            diagramPaths,
            hasDiagram,
            bbox ? JSON.stringify(bbox) : null,
            qMarks,
            safeType,
            Boolean(q.is_competency_based),
            JSON.stringify(Array.isArray(q.options) ? q.options : []),
            correctAnswer,
            JSON.stringify(steps),
            hasSolution ? "ai_unverified" : "none",
            JSON.stringify(verification.flags),
            verification.auto_verified,
            verification.auto_verified ? "in_review" : "draft",
            idx + 1
          ]
        );
      }

      const paperMeta = {
        ...(result.paper_meta ?? {}),
        validation_summary: {
          total_questions: extracted.length,
          auto_verified_count: autoVerifiedCount,
          needs_attention_count: needsAttentionCount,
          diagrams_cropped_count: diagramsCroppedCount,
          solutions_generated_count: solutionsGeneratedCount,
          topics_identified_count: topicsIdentifiedCount,
          extracted_marks_sum: Math.round(extractedMarksSum * 10) / 10
        }
      };

      await query(
        `update public.documents
         set paper_meta = $1::jsonb, extraction_status = 'needs_review', updated_at = now()
         where id = $2`,
        [JSON.stringify(paperMeta), docId]
      );

      return NextResponse.json({
        status: "needs_review",
        extracted_questions: extracted.length,
        validation_summary: paperMeta.validation_summary
      });
    }

    if (doc.doc_type === "pupil_performance") {
      const existingQuestions = await query<{
        id: string;
        question_number: string;
        chapter_id: string | null;
        topic_id: string | null;
      }>(
        `select id, question_number, chapter_id, topic_id
         from public.questions
         where subject_id = $1 and exam_year = $2 and content_origin = 'official'`,
        [doc.subject_id, doc.exam_year]
      );

      const qMap = new Map(
        existingQuestions.map((q) => [normalizeQuestionKey(q.question_number), q])
      );

      const items = await extractPupilPerformanceFromPdf(pdfBase64, {
        subjectName,
        examYear: doc.exam_year,
        existingQuestionNumbers: existingQuestions.map((q) => q.question_number)
      });

      let matchedCount = 0;
      for (const item of items) {
        const match = qMap.get(normalizeQuestionKey(item.question_number));
        if (match) {
          await query(
            `update public.questions
             set correct_answer = $1,
                 marking_scheme_steps = $2::jsonb,
                 examiner_comments = $3,
                 solution_origin = 'official_cisce',
                 updated_at = now()
             where id = $4`,
            [
              item.correct_answer || null,
              JSON.stringify(item.marking_scheme_steps ?? []),
              item.examiner_comments || null,
              match.id
            ]
          );
          matchedCount++;
        }

        const chunkText = `CISCE ${doc.exam_year} Pupil Performance — Q${item.question_number}: ${item.correct_answer}. Examiner comments: ${item.examiner_comments}`;
        const embedding = await embedText(chunkText);
        await query(
          `insert into public.document_chunks
            (document_id, chapter_id, topic_id, page_number, chunk_type, content, embedding_json)
           values ($1, $2, $3, $4, 'examiner_comment', $5, $6::jsonb)`,
          [
            doc.id,
            match?.chapter_id ?? null,
            match?.topic_id ?? null,
            item.page_number || null,
            chunkText,
            embedding ? JSON.stringify(embedding) : null
          ]
        );
      }

      await query(
        `update public.documents
         set extraction_status = 'published', published_at = now(), updated_at = now()
         where id = $1`,
        [docId]
      );

      return NextResponse.json({
        status: "published",
        extracted_items: items.length,
        matched_questions: matchedCount
      });
    }

    return NextResponse.json({ error: "Unsupported document type" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Extraction failed";
    await query(
      `update public.documents
       set extraction_status = 'failed', extraction_error = $1, updated_at = now()
       where id = $2`,
      [message, docId]
    ).catch(() => {});

    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
