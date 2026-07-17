import { api, apiBlob, apiUpload, isApiError } from './client';

export type PlaybookScheduleMode = 'weekdays' | 'calendar';
export type PlaybookTaskStatus = 'pending' | 'in_progress' | 'complete' | 'skipped';
export type PlaybookEvidenceSource = 'manual' | 'camera' | 'voice';
export type PlaybookTaskType =
  | 'work'
  | 'inspection'
  | 'delivery'
  | 'milestone'
  | 'quality'
  | 'customer'
  | 'record';
export type PlaybookOptionValue = string | boolean;

export interface PlaybookChoice {
  value: string;
  label: string;
}

export interface PlaybookOptionDefinition {
  key: string;
  label: string;
  description: string;
  type: 'boolean' | 'select';
  defaultValue: PlaybookOptionValue;
  choices?: PlaybookChoice[];
}

export interface PlaybookPhase {
  key: string;
  name: string;
  startDay: number;
  endDay: number;
}

export interface PlaybookTaskCondition {
  optionKey: string;
  values: PlaybookOptionValue[];
}

export interface PlaybookTemplateTask {
  key: string;
  day: number;
  phaseKey: string;
  title: string;
  description: string;
  trade: string;
  taskType: PlaybookTaskType;
  prerequisites: string[];
  conditions?: PlaybookTaskCondition[];
  critical?: boolean;
  requiresEvidence?: boolean;
}

export interface PlaybookSummary {
  key: string;
  name: string;
  description: string;
  version: number;
  maxDay: number;
  taskCount?: number;
  phaseCount?: number;
}

export interface PlaybookCatalog extends PlaybookSummary {
  phases: PlaybookPhase[];
  options: PlaybookOptionDefinition[];
  tasks: PlaybookTemplateTask[];
}

export interface PlaybookEvidence {
  id: string;
  note: string;
  source: PlaybookEvidenceSource;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  contentUrl: string | null;
}

export interface PlaybookPrerequisiteTask {
  key: string;
  title: string;
  status: string;
}

export interface ProjectPlaybookTask {
  id: string;
  templateTaskKey: string;
  day: number;
  plannedDate: string;
  phaseKey: string;
  phaseName: string;
  title: string;
  description: string;
  trade: string;
  taskType: PlaybookTaskType;
  status: PlaybookTaskStatus;
  critical: boolean;
  requiresEvidence: boolean;
  prerequisites: string[];
  prerequisiteTasks: PlaybookPrerequisiteTask[];
  isBlocked: boolean;
  blockedBy: PlaybookPrerequisiteTask[];
  notes: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidence: PlaybookEvidence[];
}

export interface ProjectPlaybookSummary {
  total: number;
  complete: number;
  inProgress: number;
  blocked: number;
  overdue: number;
  percent: number;
}

export interface ProjectPlaybook {
  id: string;
  projectId: string;
  templateKey: string;
  templateVersion: number;
  scheduleMode: PlaybookScheduleMode;
  startDate: string;
  options: Record<string, PlaybookOptionValue>;
  createdAt: string;
  updatedAt: string;
  tasks: ProjectPlaybookTask[];
  summary: ProjectPlaybookSummary;
}

export interface ApplyPlaybookInput {
  templateKey: string;
  startDate: string;
  scheduleMode: PlaybookScheduleMode;
  options: Record<string, PlaybookOptionValue>;
}

export interface UpdatePlaybookScheduleInput {
  startDate: string;
  scheduleMode: PlaybookScheduleMode;
}

export interface UpdatePlaybookTaskInput {
  status?: PlaybookTaskStatus;
  notes?: string;
}

export function listPlaybooks() {
  return api<{ playbooks: PlaybookSummary[] }>('/api/playbooks');
}

export function getPlaybookTemplate(templateKey = 'home-build-89') {
  return api<{ playbook: PlaybookCatalog }>(`/api/playbooks/${encodeURIComponent(templateKey)}`);
}

export function applyPlaybook(projectId: string, input: ApplyPlaybookInput) {
  return api<{ playbook: ProjectPlaybook }>(
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/apply`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export async function getProjectPlaybook(projectId: string): Promise<ProjectPlaybook | null> {
  try {
    const result = await api<{ playbook: ProjectPlaybook }>(
      `/api/playbooks/projects/${encodeURIComponent(projectId)}`,
    );
    return result.playbook;
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}

export function updateProjectPlaybookSchedule(
  projectId: string,
  input: UpdatePlaybookScheduleInput,
) {
  return api<{ playbook: ProjectPlaybook }>(
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/schedule`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export function updateProjectPlaybookTask(
  projectId: string,
  taskId: string,
  input: UpdatePlaybookTaskInput,
) {
  return api<{ task: ProjectPlaybookTask }>(
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export function addPlaybookTaskEvidence(
  projectId: string,
  taskId: string,
  input: { photo?: File; note?: string; source: PlaybookEvidenceSource },
) {
  const formData = new FormData();
  if (input.photo) formData.append('photo', input.photo, input.photo.name);
  if (input.note?.trim()) formData.append('note', input.note.trim());
  formData.append('source', input.source);
  return apiUpload<{ evidence: PlaybookEvidence }>(
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/evidence`,
    formData,
  );
}

export function getPlaybookEvidenceContent(
  projectId: string,
  taskId: string,
  evidence: Pick<PlaybookEvidence, 'id' | 'contentUrl'>,
) {
  const contentPath = evidence.contentUrl ||
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/evidence/${encodeURIComponent(evidence.id)}/content`;
  return apiBlob(contentPath);
}

export function deletePlaybookTaskEvidence(
  projectId: string,
  taskId: string,
  evidenceId: string,
) {
  return api<{ ok: true }>(
    `/api/playbooks/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/evidence/${encodeURIComponent(evidenceId)}`,
    { method: 'DELETE' },
  );
}
