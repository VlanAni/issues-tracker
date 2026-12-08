import { ApiError } from '../types/issue';

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let token: string | null = null;
  try {
    token = localStorage.getItem('auth_token');
  } catch {
    // Cookie sessions also work when browser storage is unavailable.
  }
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
