import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getLocalOcrAssetPaths,
  LocalOcrError,
  MAX_OCR_PDF_PAGES,
  OCR_PDF_RENDER_WIDTH,
  ocrImageBuffer,
  ocrPdfBuffer,
} from './local-ocr';

describe('offline OCR configuration', () => {
  it('uses packaged local worker, core, and English language assets', () => {
    const assets = getLocalOcrAssetPaths();

    expect(Object.values(assets).every(path.isAbsolute)).toBe(true);
    expect(assets.workerPath).not.toMatch(/^https?:/i);
    expect(assets.corePath).not.toMatch(/^https?:/i);
    expect(assets.langPath).not.toMatch(/^https?:/i);
    expect(existsSync(assets.workerPath)).toBe(true);
    expect(existsSync(path.join(assets.corePath, 'tesseract-core-lstm.wasm.js'))).toBe(true);
    expect(existsSync(assets.trainedDataPath)).toBe(true);
  });

  it('keeps PDF OCR bounded for predictable CPU and memory use', () => {
    expect(MAX_OCR_PDF_PAGES).toBe(25);
    expect(OCR_PDF_RENDER_WIDTH).toBe(1_600);
  });

  it('rejects empty inputs before starting a worker', async () => {
    await expect(ocrImageBuffer(Buffer.alloc(0))).rejects.toMatchObject({
      name: 'LocalOcrError',
      code: 'OCR_INVALID_INPUT',
    });
    await expect(ocrPdfBuffer(Buffer.alloc(0))).rejects.toMatchObject({
      name: 'LocalOcrError',
      code: 'OCR_INVALID_INPUT',
    });
  });

  it('provides stable typed errors for route-level handling', () => {
    const error = new LocalOcrError('OCR_PDF_PAGE_LIMIT', 'Too many pages');

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('LocalOcrError');
    expect(error.code).toBe('OCR_PDF_PAGE_LIMIT');
  });
});
