// THE CONDENSER - deterministic document extraction (+ .zip + optional AI fallback)
// POST /api/extract/:fileId[?mode=ai]
// Default path is 100% local (zero AI credits). Passing ?mode=ai invokes the
// chunked Claude fallback when the user explicitly requests AI analysis on an
// unrecognized document layout.

import { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import { extractPdfText } from '../services/pdf-text.js';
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
import { extractFromImage, extractFromPdf, extractFromText } from '../services/vision-extract.js';

export const extractRouter = Router();

interface FeedbackExample {
  text: string;
  correctedTrade: string;
}

async function getFeedbackExamples(userId: string): Promise<FeedbackExample[]> {
  const feedback = await prisma.classificationFeedback.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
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
    const fallbackTrade =
      directResult.trade === 'Uncategorized'
        ? contextualResult.trade
        : directResult.trade;

    return {
      text: candidate.text,
      trade: candidate.explicitTrade ?? fallbackTrade,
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
    `No reliable punch items were found in this ${kind} with local rules. Try a supported inspection report, a spreadsheet with an Item/Issue column, or run AI Extraction fallback.`,
    'NO_ITEMS_FOUND',
  );
}

async function extractSpreadsheetCandidates(filePath: string): Promise<LocalExtractionResult> {
  const tables = await readSpreadsheetTables(filePath);
  const items = tables.flatMap((rows) => extractLocalTableCandidates(rows).items);
  return { items, strategy: items.length > 0 ? 'table' : 'none' };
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

async function extractZipArchive(
  zipPath: string,
): Promise<{ candidates: LocalTextCandidate[]; ocrUsed: boolean }> {
  const JSZip = (await import('jszip')).default;
  const zipData = fs.readFileSync(zipPath);
  const archive = await JSZip.loadAsync(zipData);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'condenser-zip-'));
  const allCandidates: LocalTextCandidate[] = [];
  let ocrUsed = false;

  try {
    const entries = Object.values(archive.files).filter(
      (entry) =>
        !entry.dir &&
        !entry.name.startsWith('__MACOSX/') &&
        !path.basename(entry.name).startsWith('._'),
    );

    for (const entry of entries.slice(0, 25)) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.pdf', '.docx', '.xlsx', '.xlsm', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        continue;
      }

      const buf = await entry.async('nodebuffer');
      const innerPath = path.join(tempDir, `${Math.random().toString(36).slice(2)}${ext}`);
      fs.writeFileSync(innerPath, buf);

      try {
        if (ext === '.pdf') {
          const pdf = await extractPdfText(innerPath);
          const local = extractLocalTextCandidates(pdf.text, { allowGeneric: false });
          allCandidates.push(...local.items);
        } else if (ext === '.docx') {
          const mammoth = await import('mammoth');
          const res = await mammoth.default.extractRawText({ path: innerPath });
          allCandidates.push(...extractLocalTextCandidates(res.value).items);
        } else if (['.xlsx', '.xlsm', '.csv'].includes(ext)) {
          const res = await extractSpreadsheetCandidates(innerPath);
          allCandidates.push(...res.items);
        } else if (ext === '.txt') {
          const txt = buf.toString('utf-8');
          allCandidates.push(...extractLocalTextCandidates(txt).items);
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

  return { candidates: allCandidates, ocrUsed };
}

extractRouter.post('/:fileId', async (req, res) => {
  const { fileId } = req.params;
  const ctx = await getUserOrgContext(req.user!.userId);
  const useAiFallback = req.query.mode === 'ai' || req.body?.mode === 'ai';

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

    // Optional user-triggered AI fallback (chunked Claude extraction)
    if (useAiFallback) {
      if (!process.env.ANTHROPIC_API_KEY) {
        throw new ExtractionInputError(
          'AI extraction fallback is not configured on this server (missing ANTHROPIC_API_KEY).',
          'AI_NOT_CONFIGURED',
          503,
        );
      }

      let aiItems;
      if (mime === 'application/pdf' || extension === '.pdf') {
        const pdfContent = await extractPdfText(file.storagePath).catch(() => null);
        if (pdfContent?.text && pdfContent.text.trim().length > 200) {
          aiItems = await extractFromText(pdfContent.text, feedback);
        } else {
          const base64Pdf = fs.readFileSync(file.storagePath).toString('base64');
          aiItems = await extractFromPdf(base64Pdf, feedback);
        }
      } else if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
        const imgType: 'image/png' | 'image/jpeg' | 'image/webp' =
          extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg';
        aiItems = await extractFromImage(
          fs.readFileSync(file.storagePath).toString('base64'),
          imgType,
          feedback,
        );
      } else if (extension === '.docx') {
        const mammoth = await import('mammoth');
        const result = await mammoth.default.extractRawText({ path: file.storagePath });
        aiItems = await extractFromText(result.value, feedback);
      } else {
        const text = fs.readFileSync(file.storagePath, 'utf-8');
        aiItems = await extractFromText(text, feedback);
      }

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
        ocrUsed: false,
      });
      return;
    }

    let candidates: LocalTextCandidate[] = [];
    let strategy = 'none';
    let ocrUsed = false;

    if (mime === 'application/pdf' || extension === '.pdf') {
      let pdfContent;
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

          if (combinedResult.items.length < localResult.items.length) {
            throw new ExtractionInputError(
              'Some scanned PDF pages could not be merged reliably with the readable pages. Split the scanned pages into a smaller PDF and try again.',
              'MIXED_PDF_INCOMPLETE',
            );
          }

          localResult = combinedResult;
          ocrUsed = true;
        } catch (error) {
          wrapOcrError(error);
        }
      }

      candidates = localResult.items;
      strategy = localResult.strategy;
    } else if (mime === 'application/zip' || extension === '.zip') {
      const zipResult = await extractZipArchive(file.storagePath);
      candidates = zipResult.candidates;
      ocrUsed = zipResult.ocrUsed;
      strategy = candidates.length > 0 ? 'zip-archive' : 'none';
    } else if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
      try {
        const recognized = await ocrImageBuffer(fs.readFileSync(file.storagePath));
        const localResult = extractLocalTextCandidates(recognized.text);
        candidates = localResult.items;
        strategy = localResult.strategy;
        ocrUsed = true;
      } catch (error) {
        wrapOcrError(error);
      }

      if (candidates.length === 0) {
        throw new ExtractionInputError(
          'No readable punch-list text was found in this image. Upload a clear document image or add a typed description.',
          'IMAGE_NO_TEXT',
        );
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
    } else {
      throw new ExtractionInputError(
        `Unsupported file type: ${mime || extension}`,
        'UNSUPPORTED_FILE_TYPE',
        415,
      );
    }

    if (candidates.length === 0) throw noItemsError();

    const items = await classifyCandidates(candidates, feedback);

    await prisma.sourceFile.update({
      where: { id: fileId },
      data: {
        extractionStatus: 'done',
        extractedItemCount: items.length,
      },
    });

    console.log(
      `[Extract] ${file.originalName}: ${items.length} local items (${strategy}${ocrUsed ? ', OCR' : ''})`,
    );

    res.json({
      fileId,
      fileName: file.originalName,
      itemCount: items.length,
      items,
      engine: 'local-rules',
      strategy,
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
