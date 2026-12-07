import { api } from './client';
import type { PunchItem } from '../types';

export interface TradeStepScheduleInput {
  id?: string;
  trade: string;
  note: string;
  dueDate?: string | null;
}

export function listItems(filters?: {
  status?: string;
  trade?: string;
  projectId?: string;
  search?: string;
}) {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.trade) params.set('trade', filters.trade);
  if (filters?.projectId) params.set('projectId', filters.projectId);
  if (filters?.search) params.set('search', filters.search);
  const qs = params.toString();
  return api<{ items: PunchItem[] }>(`/api/items${qs ? `?${qs}` : ''}`);
}

export function createItemsBulk(
  items: {
    projectId: string;
    text: string;
    trade?: string;
    priority?: string;
    source?: string;
    sourceFileId?: string;
    location?: string;
    assignee?: string;
    dueDate?: string | null;
    notes?: string;
    extractedPhotoNames?: string[];
  }[],
) {
  return api<{ count: number }>('/api/items/bulk', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export function updateItem(id: string, data: Partial<PunchItem>) {
  return api<{ item: PunchItem }>(`/api/items/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function saveTradeSteps(
  id: string,
  data: {
    steps: TradeStepScheduleInput[];
    assignee?: string;
    notes?: string;
    sendDate?: string | null;
    dueDate?: string | null;
  },
) {
  return api<{ item: PunchItem }>(`/api/items/${id}/schedule`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function mergeItems(primaryId: string, duplicateIds: string[]) {
  return api<{ item: PunchItem; mergedCount: number }>('/api/items/merge', {
    method: 'POST',
    body: JSON.stringify({ primaryId, duplicateIds }),
  });
}

export function requestItemsEta(itemIds: string[]) {
  return api<{ count: number; etaRequestedAt: string }>('/api/items/eta/request', {
    method: 'POST',
    body: JSON.stringify({ itemIds }),
  });
}

export function sendTradeFeedback(
  originalText: string,
  originalTrade: string,
  correctedTrade: string,
) {
  return api<{ feedback: { id: string } }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ originalText, originalTrade, correctedTrade }),
  });
}

export function deleteItem(id: string) {
  return api<{ ok: boolean }>(`/api/items/${id}`, { method: 'DELETE' });
}
