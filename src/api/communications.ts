import { api } from './client';
import type { CommunicationLog } from '../types';

export function listCommunications(filters?: {
  projectId?: string;
  trade?: string;
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (filters?.projectId) params.set('projectId', filters.projectId);
  if (filters?.trade) params.set('trade', filters.trade);
  if (filters?.limit) params.set('limit', String(filters.limit));
  const qs = params.toString();
  return api<{ communications: CommunicationLog[] }>(
    `/api/communications${qs ? `?${qs}` : ''}`,
  );
}

export function createCommunication(data: {
  projectId?: string | null;
  trade?: string;
  recipientName?: string;
  recipientAddress?: string;
  channel: CommunicationLog['channel'];
  kind?: CommunicationLog['kind'];
  subject?: string;
  body: string;
  itemIds?: string[];
  photoIds?: string[];
}) {
  return api<{ communication: CommunicationLog }>('/api/communications', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function deleteCommunication(id: string) {
  return api<{ ok: boolean }>(`/api/communications/${id}`, { method: 'DELETE' });
}
