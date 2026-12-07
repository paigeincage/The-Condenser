import { describe, expect, it } from 'vitest';
import {
  assignPhotosToItems,
  resolveExtractedPhotoPath,
  type ExtractedPdfPhoto,
} from './pdf-images';

function fakePhoto(pageNumber: number, idx: number): ExtractedPdfPhoto {
  return {
    name: `p${pageNumber}_${idx}.png`,
    filePath: `/tmp/p${pageNumber}_${idx}.png`,
    mimeType: 'image/png',
    sizeBytes: 25_000,
    width: 600,
    height: 800,
    pageNumber,
  };
}

describe('PDF embedded photo assignment and safety', () => {
  it('assigns page photos cleanly across single and multiple items on the same page', () => {
    const photosByPage = new Map<number, ExtractedPdfPhoto[]>([
      [6, [fakePhoto(6, 1), fakePhoto(6, 2), fakePhoto(6, 3), fakePhoto(6, 4)]],
      [8, [fakePhoto(8, 1), fakePhoto(8, 2)]],
    ]);

    const assigned = assignPhotosToItems(
      [
        { pageNumber: 6 },
        { pageNumber: 6 },
        { pageNumber: 8 },
        { pageNumber: 12 },
      ],
      photosByPage,
      'file-123',
    );

    expect(assigned[0]).toEqual([
      { name: 'p6_1.png', url: '/api/files/file-123/extracted-photos/p6_1.png' },
      { name: 'p6_2.png', url: '/api/files/file-123/extracted-photos/p6_2.png' },
    ]);
    expect(assigned[1]).toEqual([
      { name: 'p6_3.png', url: '/api/files/file-123/extracted-photos/p6_3.png' },
      { name: 'p6_4.png', url: '/api/files/file-123/extracted-photos/p6_4.png' },
    ]);
    expect(assigned[2]).toEqual([
      { name: 'p8_1.png', url: '/api/files/file-123/extracted-photos/p8_1.png' },
      { name: 'p8_2.png', url: '/api/files/file-123/extracted-photos/p8_2.png' },
    ]);
    expect(assigned[3]).toEqual([]);
  });

  it('rejects path-traversal photo names while accepting valid generated photo filenames', () => {
    expect(resolveExtractedPhotoPath('file-1', 'p6_1.png')).toMatch(/p6_1\.png$/);
    expect(resolveExtractedPhotoPath('file-1', '../secret.png')).toBeNull();
    expect(resolveExtractedPhotoPath('file-1', 'arbitrary.txt')).toBeNull();
  });
});
