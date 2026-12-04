import { api } from './client';
import type { Template } from '../types';

export function listTemplates() {
  return api<{ templates: Template[] }>('/api/templates');
}

export function createTemplate(data: {
  name: string;
  type: 'email' | 'text';
  kind?: 'scope' | 'eta_request' | 'followup';
  subject?: string;
  body: string;
  isDefault?: boolean;
}) {
  return api<{ template: Template }>('/api/templates', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateTemplate(id: string, data: Partial<Template>) {
  return api<{ template: Template }>(`/api/templates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function deleteTemplate(id: string) {
  return api<{ ok: boolean }>(`/api/templates/${id}`, { method: 'DELETE' });
}
