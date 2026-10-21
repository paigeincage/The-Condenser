// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DropZone } from './DropZone';
import {
  MAX_SOURCE_FILE_BYTES,
  MAX_SOURCE_FILES,
  selectSourceFiles,
} from './sourceFileValidation';

afterEach(cleanup);

function sizedFile(name: string, size: number, type = 'application/pdf'): File {
  const file = new File(['test'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('source file selection', () => {
  it('accepts the reported 56.2 MB PDF and the 64 MB boundary', () => {
    const reportedPdf = sizedFile('605 Maries - confirmation.pdf', 58_915_448);
    const boundaryPdf = sizedFile('boundary.pdf', MAX_SOURCE_FILE_BYTES);

    expect(selectSourceFiles([], [reportedPdf, boundaryPdf])).toEqual({
      accepted: [reportedPdf, boundaryPdf],
      error: null,
    });
  });

  it('rejects a file one byte over the limit with a useful message', () => {
    const oversized = sizedFile('oversized.pdf', MAX_SOURCE_FILE_BYTES + 1);

    expect(selectSourceFiles([], [oversized])).toEqual({
      accepted: [],
      error: 'oversized.pdf is larger than 64 MB. Choose a smaller file.',
    });
  });

  it('retains valid files while enforcing the batch limit', () => {
    const existing = Array.from(
      { length: MAX_SOURCE_FILES - 1 },
      (_, index) => sizedFile(`existing-${index}.pdf`, 1),
    );
    const accepted = sizedFile('accepted.pdf', 1);
    const overflow = sizedFile('overflow.pdf', 1);

    expect(selectSourceFiles(existing, [accepted, overflow])).toEqual({
      accepted: [accepted],
      error: `You can upload up to ${MAX_SOURCE_FILES} files at a time.`,
    });
  });

  it('shows client-side validation feedback and advertises the limits', () => {
    const onFilesChange = vi.fn();
    const { container } = render(<DropZone files={[]} onFilesChange={onFilesChange} />);
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('File input not found');

    fireEvent.change(input, {
      target: { files: [sizedFile('too-large.pdf', MAX_SOURCE_FILE_BYTES + 1)] },
    });

    expect(screen.getByRole('alert').textContent).toContain('too-large.pdf is larger than 64 MB');
    expect(screen.getByText(/64 MB each, 20 files max/)).toBeTruthy();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});
