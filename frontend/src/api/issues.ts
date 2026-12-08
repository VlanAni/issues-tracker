import {
  ApiError,
  CreateIssuePayload,
  EditIssuePayload,
  FillAttributesPayload,
  Issue,
} from '../types/issue';

function getAuthToken(): string | null {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
      ? localStorage.getItem('auth_token')
      : null;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const resp = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const text = await resp.text();
  const data = text ? JSON.parse(text) : null;

  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      data?.error || `Request failed with status ${resp.status}`,
      data?.fields,
    );
  }
  return data as T;
}

// IM-1: Create Issue (все атрибуты за один запрос)
export function createIssue(payload: CreateIssuePayload): Promise<Issue> {
  return request<Issue>('/api/issues', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      typeId: payload.typeId,
      description: payload.description?.trim() ? payload.description : null,
      assigneeId: payload.assigneeId?.trim() ? payload.assigneeId : null,
      priorityId: payload.priorityId,
      startDate: payload.startDate,
      dueDate: payload.dueDate?.trim() ? payload.dueDate : null,
    }),
  });
}

// IM-2: Fill issue attributes (с передачей version для защиты от затирания)
export function fillIssueAttributes(id: string, payload: FillAttributesPayload): Promise<Issue> {
  return request<Issue>(`/api/issues/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: payload.name,
      typeId: payload.typeId,
      description: payload.description?.trim() ? payload.description : null,
      assigneeId: payload.assigneeId?.trim() ? payload.assigneeId : null,
      priorityId: payload.priorityId,
      startDate: payload.startDate,
      dueDate: payload.dueDate?.trim() ? payload.dueDate : null,
      version: payload.version,
    }),
  });
}

// IM-3: View issue
export function getIssue(id: string): Promise<Issue> {
  return request<Issue>(`/api/issues/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

// IM-4: Edit issue
export function editIssue(id: string, payload: EditIssuePayload): Promise<Issue> {
  return request<Issue>(`/api/issues/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      name: payload.name,
      typeId: payload.typeId,
      description: payload.description?.trim() ? payload.description : null,
      assigneeId: payload.assigneeId?.trim() ? payload.assigneeId : null,
      priorityId: payload.priorityId,
      startDate: payload.startDate,
      dueDate: payload.dueDate?.trim() ? payload.dueDate : null,
      version: payload.version,
    }),
  });
}

// IM-5: Delete issue
export function deleteIssue(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/issues/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// Смена статуса на экране просмотра задачи (IM-3)
export function changeIssueStatus(id: string, statusId: string, version: string): Promise<Issue> {
  return request<Issue>(`/api/issues/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: JSON.stringify({ statusId, version }),
  });
}