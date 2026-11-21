// THE CONDENSER - deterministic document extraction
// POST /api/extract/:fileId
// All file processing in this route is local. It does not call an AI provider.

import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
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

export const extractRouter = Router();

interface FeedbackExample {
  text: string;
  correctedTrade: string;
}

/** Load recent corrections for exact, local classification overrides. */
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
  return values.reduce((strongest, value) =>
    PRIORITY_ORDER[value] > PRIORITY_ORDER[strongest] ? value : strongest,
  'normal');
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

  // Section/location text can disambiguate short headings (for example,
  // "Missing flashing" under "Roof Structure"). Exact user feedback is
  // applied to the original text first and is never fuzzily propagated.
  const contextual = await classifyTextItems(
    candidates.map((candidate) => [
      candidate.classificationText ?? candidate.text,
      candidate.location,
    ].filter(Boolean).join(' — ')),
  );

  return candidates.map((candidate, index) => {
    const directResult = direct[index]!;
    const contextualResult = contextual[index]!;
    const fallbackTrade = directResult.trade === 'Uncategorized'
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
    `No reliable punch items were found in this ${kind}. Try a supported inspection report, a spreadsheet with an Item or Issue column, or a numbered/bulleted punch list.`,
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

/**
 * Strict confirmation reports validate their declared total and contiguous
 * issue numbers, so sparse pages cannot hide additional issues once that
 * profile succeeds. Other PDF profiles may be only partly native-text and
 * must merge OCR text before their result is considered complete.
 */
export function shouldOcrSparsePdfPages(
  nativeResult: LocalExtractionResult,
  sparsePageCount: number,
): boolean {
  return sparsePageCount > 0 && nativeResult.strategy !== 'structured-confirmation';
}

extractRouter.post('/:fileId', async (req, res) => {
  const { fileId } = req.params;
  const userId = req.user!.userId;

  const file = await prisma.sourceFile.findFirst({
    where: { id: fileId, project: { userId } },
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
    const feedback = await getFeedbackExamples(userId);
    const mime = file.mimeType.toLowerCase();
    const extension = path.extname(file.originalName).toLowerCase();
    let candidates: LocalTextCandidate[] = [];
    let strategy = 'none';
    let ocrUsed = false;

    if (mime === 'application/pdf' || extension === '.pdf') {
      let pdfContent;
      try {
        pdfContent = await extractPdfText(file.storagePath);
      } catch (error) {
        if (/password|encrypted/i.test(error instanceof Error ? error.message : String(error))) throw error;
        throw new ExtractionInputError(
          'This PDF could not be read. Export a fresh copy and upload it again.',
          'INVALID_DOCUMENT',
        );
      }

      await prisma.sourceFile.update({
        where: { id: fileId },
        data: { pageCount: pdfContent.pageCount },
      });

      // Arbitrary PDFs use only validated report profiles. This prevents a
      // partial handful of action-like sentences from masquerading as a full
      // extraction result.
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

          // OCR noise must never make an already recognized native result
          // silently smaller. Failing here is safer than presenting an
          // incomplete punch list as a successful extraction.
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

    } else if (
      mime === 'application/msword'
      || extension === '.doc'
    ) {
      throw new ExtractionInputError(
        'Legacy .doc files are not supported by the local processor. Save this file as .docx and upload it again.',
        'LEGACY_DOC_UNSUPPORTED',
        415,
      );

    } else if (
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      || extension === '.docx'
    ) {
      const mammoth = await import('mammoth');
      const result = await mammoth.default.extractRawText({ path: file.storagePath });
      const localResult = extractLocalTextCandidates(result.value);
      candidates = localResult.items;
      strategy = localResult.strategy;

    } else if (
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      || ['.xlsx', '.xlsm'].includes(extension)
    ) {
      const localResult = await extractSpreadsheetCandidates(file.storagePath);
      candidates = localResult.items;
      strategy = localResult.strategy;

    } else if (mime === 'text/csv' || extension === '.csv') {
      // ExcelJS handles quoted and multiline CSV cells; splitting on newlines
      // would corrupt valid CSV records.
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
