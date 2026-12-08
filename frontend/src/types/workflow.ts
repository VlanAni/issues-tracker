import { Issue } from './issue';

export interface Sprint {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  closed: boolean;
  issues: Issue[];
}

export interface CreateSprintPayload {
  name: string;
  startDate: string;
  endDate: string;
}

export interface BoardResponse {
  columns: Record<string, Issue[]>;
}

export type SortAttribute = '' | 'priority' | 'startDate' | 'dueDate' | 'name';
export type SortDirection = 'asc' | 'desc';

export interface BoardQueryParams {
  assigneeId?: string;
  sprintId?: string;
  attribute?: SortAttribute;
  direction?: SortDirection;
}