import { apiUpload, api, apiBlob } from './client';
import type { SourceFile, ExtractedItem } from '../types';

export function uploadFiles(projectId: string, files: File[], projectFolder?: string) {
  const form = new FormData();
  form.append('projectId', projectId);
  if (projectFolder) form.append('projectFolder', projectFolder);
  for (const f of files) form.append('files', f);
  return apiUpload<{ files: SourceFile[] }>('/api/files/upload', form);
}

export function extractFile(fileId: string, mode: 'local' | 'ai' = 'local') {
  const qs = mode === 'ai' ? '?mode=ai' : '';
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
