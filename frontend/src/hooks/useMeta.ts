import { useCallback, useEffect, useState } from 'react';
import { ApiError, Ref } from '../types/issue';

export interface MetaData {
  currentUserName: string;
  types: Ref[];
  priorities: Ref[];
  statuses: Ref[];
  users: Ref[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

function getAuthToken(): string | null {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
      ? localStorage.getItem('auth_token')
      : null;
  } catch {
    return null;
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(path, { headers, credentials: 'include' });
  const text = await resp.text();
  const data = text ? JSON.parse(text) : null;

  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      data?.error || `Failed to load ${path} (HTTP ${resp.status})`,
      data?.fields,
    );
  }
  return data as T;
}

export function useMeta(): MetaData {
  const [currentUserName, setCurrentUserName] = useState('');
  const [types, setTypes] = useState<Ref[]>([]);
  const [priorities, setPriorities] = useState<Ref[]>([]);
  const [statuses, setStatuses] = useState<Ref[]>([]);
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
      fetchJson<Ref[]>('/api/issue-types'),
      fetchJson<Ref[]>('/api/priorities'),
      fetchJson<Ref[]>('/api/users'),
      fetchJson<{ statuses: Ref[] }>('/api/lifecycle'),
      fetchJson<{ name: string }>('/api/auth/me'),
    ])
      .then(([issueTypes, prios, userList, lifecycle, me]) => {
        if (!active) return;
        setTypes(issueTypes ?? []);
        setPriorities(prios ?? []);
        setUsers(userList ?? []);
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

  return { currentUserName, types, priorities, statuses, users, loading, error, reload };
}