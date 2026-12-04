import { api, isOfflineError, SessionChangedError } from './client';
import {
  captureLocalDataContext,
  getCachedProject,
  getCachedProjects,
  isActiveLocalDataContext,
  replaceCachedProjectDetail,
  replaceCachedProjects,
} from '../db';
import { getSessionSnapshot, isCurrentSession } from '../stores/auth';
import type { Project } from '../types';

export async function listProjects() {
  const session = getSessionSnapshot();
  const context = captureLocalDataContext();
  try {
    const result = await api<{ projects: Project[] }>('/api/projects');
    if (!session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    if (
      result.projects.some(
        (project) =>
          project.userId !== session.user.id &&
          !(project.organizationId && session.user.organizationIds?.includes(project.organizationId)),
      )
    ) {
      throw new Error('The server returned a project from another account');
    }
    await replaceCachedProjects(context, result.projects).catch((error) => {
      console.warn('[offline-cache] Could not cache projects', error);
    });
    if (!isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    return result;
  } catch (err) {
    if (!isOfflineError(err) || !session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw err;
    }
    const cached = await getCachedProjects(context);
    if (cached.length > 0) return { projects: cached };
    throw err;
  }
}

export async function getProject(id: string) {
  const session = getSessionSnapshot();
  const context = captureLocalDataContext();
  try {
    const result = await api<{ project: Project }>(`/api/projects/${id}`);
    if (!session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    if (
      result.project.userId !== session.user.id &&
      !(result.project.organizationId && session.user.organizationIds?.includes(result.project.organizationId))
    ) {
      throw new Error('The server returned a project from another account');
    }
    await replaceCachedProjectDetail(context, result.project).catch((error) => {
      console.warn('[offline-cache] Could not cache project detail', error);
    });
    if (!isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw new SessionChangedError();
    }
    return result;
  } catch (err) {
    if (!isOfflineError(err) || !session || !isCurrentSession(session) || !isActiveLocalDataContext(context)) {
      throw err;
    }
    const cached = await getCachedProject(context, id);
    if (cached) return { project: cached };
    throw err;
  }
}

export function createProject(data: { address: string; community?: string; lot?: string; date?: string; userId: string }) {
  return api<{ project: Project }>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateProject(id: string, data: Partial<Project>) {
  return api<{ project: Project }>(`/api/projects/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function deleteProject(id: string) {
  return api<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' });
}
