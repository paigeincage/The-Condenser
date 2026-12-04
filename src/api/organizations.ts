import { api } from './client';
import type { Organization, OrganizationMember } from '../types';

export function getCurrentOrganization() {
  return api<{ organization: Organization }>('/api/organizations/current');
}

export function renameOrganization(name: string) {
  return api<{ organization: Organization }>('/api/organizations/current', {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function addOrganizationMember(email: string, role: 'member' | 'admin' = 'member') {
  return api<{ member: OrganizationMember }>('/api/organizations/current/members', {
    method: 'POST',
    body: JSON.stringify({ email, role }),
  });
}

export function removeOrganizationMember(memberId: string) {
  return api<{ ok: boolean }>(`/api/organizations/current/members/${memberId}`, {
    method: 'DELETE',
  });
}
