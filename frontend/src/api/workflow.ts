import { Ref } from '../types/issue';
import { BoardQueryParams, BoardResponse, CreateSprintPayload, Sprint } from '../types/workflow';
import { request } from './request';

export function listSprints(): Promise<Ref[]> {
  return request<Ref[]>('/api/sprints');
}

export function getSprint(id: string): Promise<Sprint> {
  return request<Sprint>(`/api/sprints/${encodeURIComponent(id)}`);
}

// WO-1: Create sprint
export function createSprint(payload: CreateSprintPayload): Promise<Sprint> {
  return request<Sprint>('/api/sprints', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      startDate: payload.startDate,
      endDate: payload.endDate,
    }),
  });
}

// WO-2: Link issue to sprint
export function linkIssueToSprint(sprintId: string, issueId: string): Promise<Sprint> {
  return request<Sprint>(`/api/sprints/${encodeURIComponent(sprintId)}/issues`, {
    method: 'POST',
    body: JSON.stringify({ issueId }),
  });
}

// WO-3, WO-4, WO-5: View / Filter / Sort board
export function queryBoard(params: BoardQueryParams = {}): Promise<BoardResponse> {
  const qs = new URLSearchParams();
  if (params.assigneeId) qs.set('assigneeId', params.assigneeId);
  if (params.sprintId) qs.set('sprintId', params.sprintId);
  if (params.attribute) qs.set('attribute', params.attribute);
  if (params.attribute && params.direction) qs.set('direction', params.direction);

  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<BoardResponse>(`/api/board${suffix}`);
}