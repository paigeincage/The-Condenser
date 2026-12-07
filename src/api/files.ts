import { apiUpload, api, apiBlob } from './client';
import type { SourceFile, ExtractedItem } from '../types';

export const CHUNK_THRESHOLD_BYTES = 8 * 1024 * 1024;
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

export interface UploadProgress {
  fileName: string;
  fileIndex: number;
  totalFiles: number;
  percent: number;
}

async function uploadSingleFileChunked(
  projectId: string,
  file: File,
  projectFolder: string | undefined,
  fileIndex: number,
  totalFiles: number,
  onProgress?: (progress: UploadProgress) => void,
): Promise<SourceFile> {
  const totalChunks = Math.max(1, Math.ceil(file.size / UPLOAD_CHUNK_BYTES));
  const init = await api<{ uploadId: string; chunkSizeBytes: number }>('/api/files/upload/init', {
    method: 'POST',
    body: JSON.stringify({
      projectId,
      projectFolder: projectFolder || '',
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      totalChunks,
    }),
  });

  const chunkSize = init.chunkSizeBytes || UPLOAD_CHUNK_BYTES;
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const slice = file.slice(start, end);

    const form = new FormData();
    form.append('uploadId', init.uploadId);
    form.append('chunkIndex', String(chunkIndex));
    form.append('chunk', slice, file.name);
    await apiUpload<{ ok: boolean }>('/api/files/upload/chunk', form);

    onProgress?.({
      fileName: file.name,
      fileIndex,
      totalFiles,
      percent: Math.round(((chunkIndex + 1) / totalChunks) * 100),
    });
  }

  const completed = await api<{ file: SourceFile }>('/api/files/upload/complete', {
    method: 'POST',
    body: JSON.stringify({ uploadId: init.uploadId }),
  });
  return completed.file;
}

/**
 * Upload any number of files of any size. Files over 8 MB automatically stream
 * in 8 MB chunks to bypass proxy body limits, and files upload sequentially so
 * large batches never collide in a single request.
 */
export async function uploadFiles(
  projectId: string,
  files: File[],
  projectFolder?: string,
  onProgress?: (progress: UploadProgress) => void,
): Promise<{ files: SourceFile[] }> {
  const uploaded: SourceFile[] = [];

  for (let index = 0; index < files.length; index++) {
    const file = files[index]!;
    onProgress?.({
      fileName: file.name,
      fileIndex: index,
      totalFiles: files.length,
      percent: 0,
    });

    if (file.size > CHUNK_THRESHOLD_BYTES) {
      const record = await uploadSingleFileChunked(
        projectId,
        file,
        projectFolder,
        index,
        files.length,
        onProgress,
      );
      uploaded.push(record);
    } else {
      const form = new FormData();
      form.append('projectId', projectId);
      if (projectFolder) form.append('projectFolder', projectFolder);
      form.append('files', file);
      const res = await apiUpload<{ files: SourceFile[] }>('/api/files/upload', form);
      uploaded.push(...res.files);
      onProgress?.({
        fileName: file.name,
        fileIndex: index,
        totalFiles: files.length,
        percent: 100,
      });
    }
  }

  return { files: uploaded };
}

export function extractFile(
  fileId: string,
  mode: 'local' | 'local-only' | 'ai' = 'local',
) {
  const qs = mode === 'local' ? '' : `?mode=${encodeURIComponent(mode)}`;
  return api<{
    fileId: string;
    fileName: string;
    itemCount: number;
    items: ExtractedItem[];
    engine?: string;
    strategy?: string;
    autoFallback?: boolean;
    ocrUsed?: boolean;
  }>(`/api/extract/${fileId}${qs}`, { method: 'POST' });
}

export function recordTradeFeedback(
  originalText: string,
  originalTrade: string,
  correctedTrade: string,
) {
  return api<{ feedback: { id: string } }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ originalText, originalTrade, correctedTrade }),
  });
}

export function listFiles(projectId: string) {
  return api<{ files: SourceFile[] }>(`/api/files/project/${projectId}`);
}

export function deleteFile(fileId: string) {
  return api<{ ok: boolean }>(`/api/files/${fileId}`, { method: 'DELETE' });
}

export async function downloadSourceFile(file: SourceFile): Promise<void> {
  const blob = await apiBlob(`/api/files/${file.id}/download`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.originalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
