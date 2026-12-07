// THE CONDENSER - deterministic document extraction (+ .zip + automatic AI fallback)
// POST /api/extract/:fileId[?mode=ai|local-only]
// Default path runs local deterministic rules first (zero AI credits). When an
// unrecognized 3rd-party report yields zero local items and ANTHROPIC_API_KEY is
// configured, it automatically falls back to chunked Claude extraction. Passing
// ?mode=ai forces chunked Claude extraction explicitly.

import { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import { extractPdfText, type PdfContent } from '../services/pdf-text.js';
import {
  assignPhotosToItems,
  extractPdfPhotosForPages,
} from '../services/pdf-images.js';
import { classifyBySection } from '../services/classify.js';
import { classifyTextItems } from '../services/text-classify.js';
import { readSpreadsheetTables } from '../services/spreadsheet.js';
import {
  extractLocalTableCandidates,
  extractLocalTextCandidates,
  type LocalExtractionResult,
  type LocalTextCandidate,
} from '../services/local-document-extract.js';
import { LocalOcrError, ocrImageBuffer, ocrPdfBuffer } from '../services/local-ocr.js';
import { ExtractionInputError, mapExtractionError } from '../services/extraction-errors.js';
import {
  extractFromImage,
  extractFromPdf,
  extractFromText,
  type ExtractedItem,
} from '../services/vision-extract.js';

export const extractRouter = Router();

const MAX_AI_PDF_BYTES = 30 * 1024 * 1024;

interface FeedbackExample {
  text: string;
  correctedTrade: string;
}

async function getFeedbackExamples(userId: string): Promise<FeedbackExample[]> {
  const feedback = await prisma.classificationFeedback.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return feedback.map((entry) => ({
    text: entry.originalText,
    correctedTrade: entry.correctedTrade,
  }));
}

const PRIORITY_ORDER = { normal: 0, elevated: 1, hot: 2 } as const;
type ItemPriority = keyof typeof PRIORITY_ORDER;

function strongestPriority(...values: ItemPriority[]): ItemPriority {
  return values.reduce(
    (strongest, value) =>
      PRIORITY_ORDER[value] > PRIORITY_ORDER[strongest] ? value : strongest,
    'normal',
  );
}

function severityPriority(candidate: LocalTextCandidate): ItemPriority {
  if (candidate.severity === 'critical') return 'hot';
  if (candidate.severity === 'major') return 'elevated';
  return 'normal';
}

async function classifyCandidates(
  candidates: LocalTextCandidate[],
  feedback: FeedbackExample[],
) {
  const direct = await classifyTextItems(
    candidates.map((candidate) => candidate.text),
    feedback,
  );

  const contextual = await classifyTextItems(
    candidates.map((candidate) =>
      [candidate.classificationText ?? candidate.text, candidate.location]
        .filter(Boolean)
        .join(' — '),
    ),
  );

  return candidates.map((candidate, index) => {
    const directResult = direct[index]!;
    const contextualResult = contextual[index]!;
    const resolvedTrade =
      directResult.trade !== 'Uncategorized'
        ? directResult.trade
        : contextualResult.trade !== 'Uncategorized'
          ? contextualResult.trade
          : (classifyBySection(candidate.location) ?? 'Uncategorized');

    return {
      text: candidate.text,
      trade: candidate.explicitTrade ?? resolvedTrade,
      priority: strongestPriority(
        directResult.priority,
        contextualResult.priority,
        severityPriority(candidate),
      ),
      location: candidate.location,
      repaired: candidate.repaired,
    };
  });
}

function noItemsError(kind = 'file'): ExtractionInputError {
  return new ExtractionInputError(
    `No reliable punch items were found in this ${kind}. Try a supported inspection report, a spreadsheet with an Item/Issue column, or configure AI Extraction fallback.`,
    'NO_ITEMS_FOUND',
  );
}

async function extractSpreadsheetCandidates(filePath: string): Promise<LocalExtractionResult> {
  const tables = await readSpreadsheetTables(filePath);
  const items = tables.flatMap((rows) => extractLocalTableCandidates(rows).items);
  return { items, strategy: items.length > 0 ? 'table' : 'none' };
}

async function readSpreadsheetAsText(filePath: string): Promise<string> {
  const tables = await readSpreadsheetTables(filePath);
  return tables
    .map((rows) =>
      rows
        .map((row) => row.map((cell) => cell.trim()).filter(Boolean).join(' | '))
        .filter(Boolean)
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n');
}

function wrapOcrError(error: unknown): never {
  if (error instanceof LocalOcrError) {
    const status = error.code === 'OCR_ASSETS_MISSING' ? 503 : 422;
    throw new ExtractionInputError(error.message, error.code, status);
  }
  throw error;
}

export function shouldOcrSparsePdfPages(
  nativeResult: LocalExtractionResult,
  sparsePageCount: number,
): boolean {
  return sparsePageCount > 0 && nativeResult.strategy !== 'structured-confirmation';
}

export function shouldAutoFallbackToAi(
  candidateCount: number,
  hasAnthropicKey: boolean,
  explicitMode?: string,
): boolean {
  if (explicitMode === 'local-only') return false;
  return candidateCount === 0 && hasAnthropicKey;
}

export function shouldKeepNativeItemsOnOcrError(nativeItemCount: number): boolean {
  return nativeItemCount > 0;
}

/** Convert saved HTML web reports (e.g. Spectora / HomeGauge web exports) into structured plain text. */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/td|\/th)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractZipArchive(
  zipPath: string,
): Promise<{ candidates: LocalTextCandidate[]; ocrUsed: boolean; fallbackText: string }> {
  const JSZip = (await import('jszip')).default;
  const zipData = fs.readFileSync(zipPath);
  const archive = await JSZip.loadAsync(zipData);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'condenser-zip-'));
  const allCandidates: LocalTextCandidate[] = [];
  const fallbackChunks: string[] = [];
  let ocrUsed = false;

  try {
    const entries = Object.values(archive.files).filter(
      (entry) =>
        !entry.dir &&
        !entry.name.startsWith('__MACOSX/') &&
        !path.basename(entry.name).startsWith('._'),
    );

    for (const entry of entries.slice(0, 100)) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.pdf', '.docx', '.xlsx', '.xlsm', '.csv', '.txt', '.html', '.htm', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        continue;
      }

      const buf = await entry.async('nodebuffer');
      const innerPath = path.join(tempDir, `${Math.random().toString(36).slice(2)}${ext}`);
      fs.writeFileSync(innerPath, buf);

      try {
        if (ext === '.pdf') {
          const pdf = await extractPdfText(innerPath);
          const local = extractLocalTextCandidates(pdf.text, { allowGeneric: false });
          if (local.items.length > 0) {
            allCandidates.push(...local.items);
          } else if (pdf.text.trim().length > 40) {
            fallbackChunks.push(`--- ${entry.name} ---\n${pdf.text}`);
          }
        } else if (ext === '.docx') {
          const mammoth = await import('mammoth');
          const res = await mammoth.default.extractRawText({ path: innerPath });
          const local = extractLocalTextCandidates(res.value);
          if (local.items.length > 0) allCandidates.push(...local.items);
          else if (res.value.trim().length > 40) fallbackChunks.push(`--- ${entry.name} ---\n${res.value}`);
        } else if (['.xlsx', '.xlsm', '.csv'].includes(ext)) {
          const res = await extractSpreadsheetCandidates(innerPath);
          if (res.items.length > 0) {
            allCandidates.push(...res.items);
          } else {
            const tableText = await readSpreadsheetAsText(innerPath);
            if (tableText.trim().length > 20) fallbackChunks.push(`--- ${entry.name} ---\n${tableText}`);
          }
        } else if (ext === '.txt' || ext === '.html' || ext === '.htm') {
          const raw = buf.toString('utf-8');
          const txt = ext === '.txt' ? raw : stripHtmlToText(raw);
          const local = extractLocalTextCandidates(txt);
          if (local.items.length > 0) allCandidates.push(...local.items);
          else if (txt.trim().length > 20) fallbackChunks.push(`--- ${entry.name} ---\n${txt}`);
        } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
          const recognized = await ocrImageBuffer(buf);
          allCandidates.push(...extractLocalTextCandidates(recognized.text).items);
          ocrUsed = true;
        }
      } catch {
        // Skip unreadable inner files so valid files in the archive still extract
      }
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  return {
    candidates: allCandidates,
    ocrUsed,
    fallbackText: fallbackChunks.join('\n\n'),
  };
}

async function runAiExtraction(params: {
  storagePath: string;
  mime: string;
  extension: string;
  feedback: FeedbackExample[];
  pdfContent?: PdfContent | null;
  zipFallbackText?: string;
}): Promise<ExtractedItem[]> {
  const { storagePath, mime, extension, feedback, pdfContent, zipFallbackText } = params;

  if (mime === 'application/pdf' || extension === '.pdf') {
    const resolvedPdf = pdfContent ?? (await extractPdfText(storagePath).catch(() => null));
    if (resolvedPdf?.hasRichText && resolvedPdf.text.trim().length > 200) {
      const textItems = await extractFromText(resolvedPdf.text, feedback);
      if (textItems.length > 0) return textItems;
    }
    const sizeBytes = fs.statSync(storagePath).size;
    if (sizeBytes > MAX_AI_PDF_BYTES) {
      throw new ExtractionInputError(
        'This PDF has no readable text layer and is over 30 MB, which is too large to scan. Try splitting it into smaller files.',
        'PDF_SCAN_LIMIT',
      );
    }
    const base64Pdf = fs.readFileSync(storagePath).toString('base64');
    return extractFromPdf(base64Pdf, feedback);
  }

  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
    const imgType: 'image/png' | 'image/jpeg' | 'image/webp' =
      extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg';
    return extractFromImage(
      fs.readFileSync(storagePath).toString('base64'),
      imgType,
      feedback,
    );
  }

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    extension === '.docx'
  ) {
    const mammoth = await import('mammoth');
    const result = await mammoth.default.extractRawText({ path: storagePath });
    return extractFromText(result.value, feedback);
  }

  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'text/csv' ||
    ['.xlsx', '.xlsm', '.csv'].includes(extension)
  ) {
    const tableText = await readSpreadsheetAsText(storagePath);
    return tableText.trim() ? extractFromText(tableText, feedback) : [];
  }

  if (mime === 'application/zip' || extension === '.zip') {
    const text = zipFallbackText ?? (await extractZipArchive(storagePath)).fallbackText;
    return text.trim() ? extractFromText(text, feedback) : [];
  }

  if (mime === 'text/html' || extension === '.html' || extension === '.htm') {
    const htmlText = stripHtmlToText(fs.readFileSync(storagePath, 'utf-8'));
    return htmlText.trim() ? extractFromText(htmlText, feedback) : [];
  }

  const text = fs.readFileSync(storagePath, 'utf-8');
  return extractFromText(text, feedback);
}

extractRouter.post('/:fileId', async (req, res) => {
  const { fileId } = req.params;
  const ctx = await getUserOrgContext(req.user!.userId);
  const requestedMode = typeof req.query.mode === 'string'
    ? req.query.mode
    : typeof req.body?.mode === 'string'
      ? req.body.mode
      : undefined;
  const useAiExplicitly = requestedMode === 'ai';
  const hasAnthropicKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  const file = await prisma.sourceFile.findFirst({
    where: { id: fileId, project: tenantScopeWhere(ctx) },
  });
  if (!file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  if (!fs.existsSync(file.storagePath)) {
    res.status(404).json({ error: 'File not found on disk' });
    return;
  }

  await prisma.sourceFile.update({
    where: { id: fileId },
    data: { extractionStatus: 'processing' },
  });

  try {
    const feedback = await getFeedbackExamples(ctx.userId);
    const mime = file.mimeType.toLowerCase();
    const extension = path.extname(file.originalName).toLowerCase();

    // Explicit user-triggered AI extraction (chunked Claude)
    if (useAiExplicitly) {
      if (!hasAnthropicKey) {
        throw new ExtractionInputError(
          'AI extraction fallback is not configured on this server (missing ANTHROPIC_API_KEY).',
          'AI_NOT_CONFIGURED',
          503,
        );
      }

      const aiItems = await runAiExtraction({
        storagePath: file.storagePath,
        mime,
        extension,
        feedback,
      });

      if (!aiItems || aiItems.length === 0) throw noItemsError();

      await prisma.sourceFile.update({
        where: { id: fileId },
        data: { extractionStatus: 'done', extractedItemCount: aiItems.length },
      });

      res.json({
        fileId,
        fileName: file.originalName,
        itemCount: aiItems.length,
        items: aiItems,
        engine: 'claude-chunked-fallback',
        strategy: 'ai-fallback',
        autoFallback: false,
        ocrUsed: false,
      });
      return;
    }

    let candidates: LocalTextCandidate[] = [];
    let strategy = 'none';
    let ocrUsed = false;
    let pdfContent: PdfContent | null = null;
    let zipFallbackText = '';
    let deferredOcrError: unknown = null;

    if (mime === 'application/pdf' || extension === '.pdf') {
      try {
        pdfContent = await extractPdfText(file.storagePath);
      } catch (error) {
        if (/password|encrypted/i.test(error instanceof Error ? error.message : String(error))) {
          throw error;
        }
        throw new ExtractionInputError(
          'This PDF could not be read. Export a fresh copy and upload it again.',
          'INVALID_DOCUMENT',
        );
      }

      await prisma.sourceFile.update({
        where: { id: fileId },
        data: { pageCount: pdfContent.pageCount },
      });

      let localResult = extractLocalTextCandidates(pdfContent.text, { allowGeneric: false });

      if (shouldOcrSparsePdfPages(localResult, pdfContent.sparsePageNumbers.length)) {
        try {
          const buffer = fs.readFileSync(file.storagePath);
          const ocr = await ocrPdfBuffer(buffer, pdfContent.sparsePageNumbers);
          const ocrByPage = new Map(ocr.pages.map((page) => [page.page, page.text]));
          const combinedText = pdfContent.pages
            .map((page) => ocrByPage.get(page.pageNumber) || page.text)
            .join('\n\n');
          const fullyScanned = pdfContent.sparsePageNumbers.length === pdfContent.pageCount;
          const combinedResult = extractLocalTextCandidates(combinedText, {
            allowGeneric: fullyScanned,
          });

          if (combinedResult.items.length >= localResult.items.length) {
            localResult = combinedResult;
            ocrUsed = true;
          } else {
            console.warn(
              `[Extract] Keeping ${localResult.items.length} native PDF items after sparse-page OCR returned fewer items (${combinedResult.items.length}) for ${file.originalName}`,
            );
          }
        } catch (error) {
          if (shouldKeepNativeItemsOnOcrError(localResult.items.length)) {
            console.warn(
              `[Extract] Sparse-page OCR skipped for ${file.originalName} (keeping ${localResult.items.length} native items):`,
              error instanceof Error ? error.message : String(error),
            );
          } else if (hasAnthropicKey && requestedMode !== 'local-only') {
            console.warn(
              `[Extract] Local OCR unavailable/exceeded for ${file.originalName}; deferring to automatic AI fallback:`,
              error instanceof Error ? error.message : String(error),
            );
            deferredOcrError = error;
          } else {
            wrapOcrError(error);
          }
        }
      }

      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (mime === 'application/zip' || extension === '.zip') {
      const zipResult = await extractZipArchive(file.storagePath);
      candidates = zipResult.candidates;
      ocrUsed = zipResult.ocrUsed;
      zipFallbackText = zipResult.fallbackText;
      strategy = candidates.length > 0 ? 'zip-archive' : 'none';
    } else if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
      try {
        const recognized = await ocrImageBuffer(fs.readFileSync(file.storagePath));
        const localResult = extractLocalTextCandidates(recognized.text);
        candidates = localResult.items;
        strategy = localResult.strategy;
        ocrUsed = true;
      } catch (error) {
        if (hasAnthropicKey && requestedMode !== 'local-only') {
          deferredOcrError = error;
        } else {
          wrapOcrError(error);
        }
      }
    } else if (mime === 'application/msword' || extension === '.doc') {
      throw new ExtractionInputError(
        'Legacy .doc files are not supported by the local processor. Save this file as .docx and upload it again.',
        'LEGACY_DOC_UNSUPPORTED',
        415,
      );
    } else if (
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      extension === '.docx'
    ) {
      const mammoth = await import('mammoth');
      const result = await mammoth.default.extractRawText({ path: file.storagePath });
      const localResult = extractLocalTextCandidates(result.value);
      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      ['.xlsx', '.xlsm'].includes(extension)
    ) {
      const localResult = await extractSpreadsheetCandidates(file.storagePath);
      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (mime === 'text/csv' || extension === '.csv') {
      const localResult = await extractSpreadsheetCandidates(file.storagePath);
      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (mime === 'text/plain' || extension === '.txt') {
      const text = fs.readFileSync(file.storagePath, 'utf-8');
      const localResult = extractLocalTextCandidates(text);
      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (mime === 'text/html' || extension === '.html' || extension === '.htm') {
      const htmlText = stripHtmlToText(fs.readFileSync(file.storagePath, 'utf-8'));
      const localResult = extractLocalTextCandidates(htmlText);
      candidates = localResult.items;
      strategy = localResult.strategy;
    } else {
      throw new ExtractionInputError(
        `Unsupported file type: ${mime || extension}`,
        'UNSUPPORTED_FILE_TYPE',
        415,
      );
    }

    // Automatic AI fallback when local deterministic rules found 0 items
    if (shouldAutoFallbackToAi(candidates.length, hasAnthropicKey, requestedMode)) {
      try {
        console.log(
          `[Extract] Local rules matched 0 items for ${file.originalName}; running automatic AI fallback`,
        );
        const aiItems = await runAiExtraction({
          storagePath: file.storagePath,
          mime,
          extension,
          feedback,
          pdfContent,
          zipFallbackText,
        });

        if (aiItems && aiItems.length > 0) {
          await prisma.sourceFile.update({
            where: { id: fileId },
            data: { extractionStatus: 'done', extractedItemCount: aiItems.length },
          });

          console.log(
            `[Extract] ${file.originalName}: ${aiItems.length} items via automatic AI fallback`,
          );

          res.json({
            fileId,
            fileName: file.originalName,
            itemCount: aiItems.length,
            items: aiItems,
            engine: 'claude-auto-fallback',
            strategy: 'ai-auto-fallback',
            autoFallback: true,
            ocrUsed,
          });
          return;
        }
      } catch (aiError) {
        console.warn(
          `[Extract] Automatic AI fallback failed for ${file.originalName}:`,
          aiError instanceof Error ? aiError.message : String(aiError),
        );
      }
    }

    // Last-resort local generic pass for concise/custom PDFs when AI is not configured or failed
    if (candidates.length === 0 && pdfContent?.text.trim()) {
      const genericPdfResult = extractLocalTextCandidates(pdfContent.text, { allowGeneric: true });
      if (genericPdfResult.items.length > 0) {
        candidates = genericPdfResult.items;
        strategy = genericPdfResult.strategy;
      }
    }

    if (candidates.length === 0) {
      if (deferredOcrError) wrapOcrError(deferredOcrError);
      if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
        throw new ExtractionInputError(
          'No readable punch-list text was found in this image. Upload a clear document image or add a typed description.',
          'IMAGE_NO_TEXT',
        );
      }
      throw noItemsError();
    }

    const classifiedItems = await classifyCandidates(candidates, feedback);

    let itemsWithPhotos = classifiedItems.map((item) => ({
      ...item,
      extractedPhotos: [] as Array<{ name: string; url: string }>,
    }));

    if (mime === 'application/pdf' || extension === '.pdf') {
      const candidatePages = candidates
        .map((c) => c.pageNumber)
        .filter((n): n is number => typeof n === 'number' && n >= 1);
      if (candidatePages.length > 0) {
        const photosByPage = await extractPdfPhotosForPages(
          file.storagePath,
          fileId,
          candidatePages,
        );
        const assigned = assignPhotosToItems(candidates, photosByPage, fileId);
        itemsWithPhotos = classifiedItems.map((item, idx) => ({
          ...item,
          extractedPhotos: assigned[idx] ?? [],
        }));
      }
    }

    await prisma.sourceFile.update({
      where: { id: fileId },
      data: {
        extractionStatus: 'done',
        extractedItemCount: itemsWithPhotos.length,
      },
    });

    const totalExtractedPhotos = itemsWithPhotos.reduce(
      (sum, item) => sum + item.extractedPhotos.length,
      0,
    );
    console.log(
      `[Extract] ${file.originalName}: ${itemsWithPhotos.length} local items (${strategy}${ocrUsed ? ', OCR' : ''}${totalExtractedPhotos > 0 ? `, ${totalExtractedPhotos} photos` : ''})`,
    );

    res.json({
      fileId,
      fileName: file.originalName,
      itemCount: itemsWithPhotos.length,
      items: itemsWithPhotos,
      engine: 'local-rules',
      strategy,
      autoFallback: false,
      ocrUsed,
    });
  } catch (error) {
    console.error(`[Extract] Error processing ${file.originalName}:`, error);
    await prisma.sourceFile.update({
      where: { id: fileId },
      data: { extractionStatus: 'failed' },
    });
    const response = mapExtractionError(error);
    res.status(response.status).json(response.body);
  }
});
