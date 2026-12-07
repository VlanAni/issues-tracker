import { Ref } from '../types/issue';
import { request } from './request';

export interface Transition {
  from: Ref;
  to: Ref;
  allowedRoles: Ref[];
  allowAuthor: boolean;
}

export interface Lifecycle {
  statuses: Ref[];
  transitions: Transition[];
}

export function createStatus(name: string) {
  return request<Ref>('/api/statuses', { method: 'POST', body: JSON.stringify({ name }) });
}

export function createTransition(fromId: string, toId: string) {
  return request<Transition>('/api/transitions', {
    method: 'POST', body: JSON.stringify({ fromId, toId }),
  });
}

export function saveRules(rule: Transition, roleIds: string[], allowAuthor: boolean) {
  const path = '/api/transitions/' + encodeURIComponent(rule.from.id) + '/' + encodeURIComponent(rule.to.id);
  return request<Transition>(path, { method: 'PUT', body: JSON.stringify({ roleIds, allowAuthor }) });
}
