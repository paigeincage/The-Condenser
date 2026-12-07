// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DropZone } from './DropZone';
import { selectSourceFiles } from './sourceFileValidation';

afterEach(cleanup);

function sizedFile(name: string, size: number, type = 'application/pdf'): File {
  const file = new File(['test'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('source file selection', () => {
  it('accepts very large PDFs, HTML web reports, and ZIP bundles with no size ceiling', () => {
    const hugePdf = sizedFile('massive-report.pdf', 250 * 1024 * 1024);
    const htmlReport = sizedFile('spectora-report.html', 120_000, 'text/html');
    const zipBundle = sizedFile('inspection-pack.zip', 80 * 1024 * 1024, 'application/zip');

    expect(selectSourceFiles([], [hugePdf, htmlReport, zipBundle])).toEqual({
      accepted: [hugePdf, htmlReport, zipBundle],
      error: null,
    });
  });

  it('accepts unlimited batch sizes without dropping files', () => {
    const existing = Array.from({ length: 25 }, (_, i) => sizedFile(`existing-${i}.pdf`, 1_024));
    const incoming = Array.from({ length: 15 }, (_, i) => sizedFile(`incoming-${i}.pdf`, 1_024));

    const result = selectSourceFiles(existing, incoming);
    expect(result.accepted).toHaveLength(15);
    expect(result.error).toBeNull();
  });

  it('rejects unsupported file types with a clear validation message', () => {
    const valid = sizedFile('report.pdf', 2_048);
    const invalid = sizedFile('installer.exe', 2_048, 'application/octet-stream');

    expect(selectSourceFiles([], [valid, invalid])).toEqual({
      accepted: [valid],
      error: 'installer.exe is not a supported file type.',
    });
  });

  it('shows client-side validation feedback and advertises unlimited local-first uploads', () => {
    const onFilesChange = vi.fn();
    const { container } = render(<DropZone files={[]} onFilesChange={onFilesChange} />);
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('File input not found');

    expect(input.accept).toContain('.zip');
    expect(input.accept).toContain('.html');

    fireEvent.change(input, {
      target: { files: [sizedFile('malware.exe', 1_024, 'application/octet-stream')] },
    });

    expect(screen.getByRole('alert').textContent).toContain('malware.exe is not a supported file type.');
    expect(screen.getByText(/no file size or batch limit/i)).toBeTruthy();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});
