import { useCallback, useEffect, useState } from 'react';
import { Lifecycle, Transition } from '../api/lifecycle';
import { request } from '../api/request';
import { ApiError, Ref } from '../types/issue';

export interface MetaData {
  currentUserName: string;
  types: Ref[];
  priorities: Ref[];
  statuses: Ref[];
  transitions: Transition[];
  users: Ref[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useMeta(): MetaData {
  const [currentUserName, setCurrentUserName] = useState('');
  const [types, setTypes] = useState<Ref[]>([]);
  const [priorities, setPriorities] = useState<Ref[]>([]);
  const [statuses, setStatuses] = useState<Ref[]>([]);
  const [transitions, setTransitions] = useState<Transition[]>([]);
  const [users, setUsers] = useState<Ref[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      request<Ref[]>('/api/issue-types'),
      request<Ref[]>('/api/priorities'),
      request<Ref[]>('/api/users'),
      request<Lifecycle>('/api/lifecycle'),
      request<{ name: string }>('/api/auth/me'),
    ])
      .then(([issueTypes, prios, userList, lifecycle, me]) => {
        if (!active) return;
        setTypes(issueTypes ?? []);
        setPriorities(prios ?? []);
        setUsers(userList ?? []);
        setTransitions(lifecycle?.transitions ?? []);
        setStatuses(lifecycle?.statuses ?? []);
        setCurrentUserName(me?.name ?? '');
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load reference data from server');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tick]);

  return { currentUserName, types, priorities, statuses, transitions, users, loading, error, reload };
}