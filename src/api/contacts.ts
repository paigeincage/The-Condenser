import { api, isOfflineError, SessionChangedError } from './client';
import {
  captureLocalDataContext,
  getCachedContacts,
  isActiveLocalDataContext,
  replaceCachedContacts,
} from '../db';
import { getSessionSnapshot, isCurrentSession } from '../stores/auth';
import type { Contact } from '../types';

export async function listContacts(search?: string) {
  const session = getSessionSnapshot();
  const context = captureLocalDataContext();
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  try {
    const result = await api<{ contacts: Contact[] }>(`/api/contacts${q}`);
    if (!session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    if (
      result.contacts.some(
        (contact) =>
          contact.userId !== session.user.id &&
          !(contact.organizationId && session.user.organizationIds?.includes(contact.organizationId)),
      )
    ) {
      throw new Error('The server returned a contact from another account');
    }
    if (!search) {
      await replaceCachedContacts(context, result.contacts).catch((error) => {
        console.warn('[offline-cache] Could not cache contacts', error);
      });
    }
    if (!isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    return result;
  } catch (err) {
    if (!isOfflineError(err) || !session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw err;
    }
    const cached = await getCachedContacts(context);
    if (cached.length > 0) {
      const filtered = search
        ? cached.filter((c) => {
            const s = search.toLowerCase();
            return c.name.toLowerCase().includes(s) || c.trade.toLowerCase().includes(s) || c.company.toLowerCase().includes(s);
          })
        : cached;
      return { contacts: filtered };
    }
    throw err;
  }
}

export function createContact(data: Partial<Contact>) {
  return api<{ contact: Contact }>('/api/contacts', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateContact(id: string, data: Partial<Contact>) {
  return api<{ contact: Contact }>(`/api/contacts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function deleteContact(id: string) {
  return api<{ ok: boolean }>(`/api/contacts/${id}`, { method: 'DELETE' });
}
