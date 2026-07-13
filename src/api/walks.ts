import { api, apiUpload } from './client';
import type { ExtractedItem, PunchItem } from '../types';

export type WalkSource = 'phone' | 'meta_simulation';
export type WalkStatus = 'active' | 'completed' | 'abandoned';

export interface WalkSession {
  id: string;
  projectId: string;
  source: WalkSource;
  dispatchEnabled: boolean;
  status: WalkStatus;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  captureCount?: number;
  photos?: WalkPhoto[];
}

export interface WalkPhoto {
  id: string;
  punchItemId: string;
  walkSessionId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  captureSource: WalkSource;
  confidence: number | null;
  createdAt: string;
  contentUrl: string;
}

export interface WalkCaptureUpload {
  photo: Blob;
  fileName: string;
  clientCaptureId: string;
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string;
  confidence: number | null;
  captureSource: WalkSource;
}

export interface WalkExtractionItem extends ExtractedItem {
  confidence?: number;
}

export function createWalk(data: {
  projectId: string;
  source: WalkSource;
  dispatchEnabled: boolean;
}) {
  return api<{ walk: WalkSession }>('/api/walks', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function completeWalk(id: string) {
  return api<{ walk: WalkSession }>(`/api/walks/${id}/complete`, {
    method: 'PATCH',
  });
}

export function abandonWalk(id: string) {
  return api<{ walk: WalkSession }>(`/api/walks/${id}/abandon`, {
    method: 'PATCH',
  });
}

export function listProjectWalks(projectId: string) {
  return api<{ walks: WalkSession[] }>(`/api/walks/project/${projectId}`);
}

export function classifyWalkText(text: string) {
  return api<{ items: WalkExtractionItem[] }>('/api/voice/extract', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function uploadWalkCapture(walkId: string, capture: WalkCaptureUpload) {
  const formData = new FormData();
  formData.append('photo', capture.photo, capture.fileName);
  formData.append('clientCaptureId', capture.clientCaptureId);
  formData.append('text', capture.text);
  formData.append('trade', capture.trade);
  formData.append('priority', capture.priority);
  formData.append('location', capture.location);
  if (capture.confidence !== null) formData.append('confidence', String(capture.confidence));
  formData.append('captureSource', capture.captureSource);
  return apiUpload<{ item: PunchItem; photo: WalkPhoto }>(
    `/api/walks/${walkId}/captures`,
    formData,
  );
}
