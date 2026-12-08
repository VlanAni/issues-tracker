import { request } from './request';
import {
  CreateIssuePayload,
  EditIssuePayload,
  FillAttributesPayload,
  Issue,
} from '../types/issue';

// IM-1: Create Issue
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

// IM-2: Fill issue attributes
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

// Для кнопки Apply New Status на экране просмотра задачи (IM-3)
export function changeIssueStatus(id: string, statusId: string, version: string): Promise<Issue> {
  return request<Issue>(`/api/issues/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: JSON.stringify({ statusId, version }),
  });
}