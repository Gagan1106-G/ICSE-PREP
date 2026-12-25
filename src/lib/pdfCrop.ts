import { createCanvas } from "@napi-rs/canvas";
import sharp from "sharp";

interface RenderedPage {
  buffer: Buffer;
  width: number;
  height: number;
}

/**
 * Renders individual pages of an official PDF on demand and crops normalized
 * [ymin, xmin, ymax, xmax] (0..1000) bounding boxes returned by Gemini.
 * Caches rendered pages in memory during a single extraction run.
 */
export class PdfDiagramCropper {
  private pdfBuffer: Buffer;
  private pageCache = new Map<number, RenderedPage>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pdfDocPromise: Promise<any> | null = null;

  constructor(pdfBuffer: Buffer) {
    this.pdfBuffer = pdfBuffer;
  }

  private async getPdfDocument() {
    if (!this.pdfDocPromise) {
      this.pdfDocPromise = (async () => {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(this.pdfBuffer),
          useSystemFonts: true,
          isEvalSupported: false,
          disableFontFace: true
        });
        return loadingTask.promise;
      })();
    }
    return this.pdfDocPromise;
  }

  private async renderPage(pageNumber: number): Promise<RenderedPage | null> {
    const cached = this.pageCache.get(pageNumber);
    if (cached) return cached;

    try {
      const pdfDoc = await this.getPdfDocument();
      if (pageNumber < 1 || pageNumber > pdfDoc.numPages) return null;

      const page = await pdfDoc.getPage(pageNumber);
      const scale = 2.0; // Crisp 144+ DPI for Physics ray diagrams & circuits
      const viewport = page.getViewport({ scale });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);

      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d");

      // White background so transparent PDFs stay crisp
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      await page.render({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        canvasContext: ctx as any,
        viewport
      }).promise;

      const buffer = canvas.toBuffer("image/png");
      const rendered = { buffer, width, height };
      this.pageCache.set(pageNumber, rendered);
      return rendered;
    } catch (err) {
      console.warn(`[PdfDiagramCropper] Failed to render page ${pageNumber}:`, err);
      return null;
    }
  }

  /**
   * Crops a diagram from `pageNumber` using normalized [ymin, xmin, ymax, xmax] in 0..1000.
   * Adds a small 2% safety margin so arrows, labels, and axis ticks are never clipped.
   */
  async cropDiagram(pageNumber: number, box: number[]): Promise<Buffer | null> {
    if (!Array.isArray(box) || box.length !== 4) return null;

    const [rawYMin, rawXMin, rawYMax, rawXMax] = box.map((n) => Number(n));
    if (
      [rawYMin, rawXMin, rawYMax, rawXMax].some((n) => Number.isNaN(n)) ||
      rawYMax <= rawYMin ||
      rawXMax <= rawXMin
    ) {
      return null;
    }

    const page = await this.renderPage(pageNumber);
    if (!page) return null;

    const pad = 20; // 2% padding on 0..1000 scale
    const yMin = Math.max(0, rawYMin - pad);
    const xMin = Math.max(0, rawXMin - pad);
    const yMax = Math.min(1000, rawYMax + pad);
    const xMax = Math.min(1000, rawXMax + pad);

    const left = Math.max(0, Math.floor((xMin / 1000) * page.width));
    const top = Math.max(0, Math.floor((yMin / 1000) * page.height));
    const width = Math.min(page.width - left, Math.ceil(((xMax - xMin) / 1000) * page.width));
    const height = Math.min(page.height - top, Math.ceil(((yMax - yMin) / 1000) * page.height));

    if (width < 24 || height < 24) return null;

    try {
      return await sharp(page.buffer)
        .extract({ left, top, width, height })
        .png({ quality: 92 })
        .toBuffer();
    } catch (err) {
      console.warn(`[PdfDiagramCropper] Sharp crop failed on page ${pageNumber}:`, err);
      return null;
    }
  }
}
