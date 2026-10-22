// ═══════════════════════════════════════════════
// THE CONDENSER — PDF Text Extraction
// Strategy: Extract text via pdf-parse v2 (pure JS, pdfjs-based).
// Native text is always preferred. Sparse pages can be rendered and sent to
// the local OCR service without using a paid AI provider.
// ═══════════════════════════════════════════════

import fs from 'fs';
import { PDFParse } from 'pdf-parse';

export interface PdfContent {
  text: string;
  pageCount: number;
  hasRichText: boolean;
  pages: Array<{ pageNumber: number; text: string }>;
  sparsePageNumbers: number[];
}

/**
 * Extract text from a PDF using pdf-parse v2.
 * Returns the full text and whether it's "rich" (has enough content to classify).
 * Throws on unreadable/corrupt PDFs — callers must catch and fall back.
 */
export async function extractPdfText(filePath: string): Promise<PdfContent> {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const parser = new PDFParse({ data });
  try {
    const result = await parser.getText();
    const pageCount = result.total ?? 0;

    const pages = result.pages.map((page) => ({
      pageNumber: page.num,
      text: page.text,
    }));
    const sparsePageNumbers = pages
      .filter((page) => page.text.replace(/\s+/g, '').length < 40)
      .map((page) => page.pageNumber);

    // Consider text "rich" if we get at least 50 chars per page on average
    const avgCharsPerPage = result.text.length / Math.max(pageCount, 1);
    const hasRichText = avgCharsPerPage > 50;

    return { text: result.text, pageCount, hasRichText, pages, sparsePageNumbers };
  } finally {
    await parser.destroy();
  }
}

export async function getPageCount(filePath: string): Promise<number> {
  const content = await extractPdfText(filePath);
  return content.pageCount;
}
