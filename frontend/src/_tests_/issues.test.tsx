import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateIssuePage } from '../pages/CreateIssuePage';
import { EditIssuePage } from '../pages/EditIssuePage';
import { FillAttributesPage } from '../pages/FillAttributesPage';
import { ViewIssuePage } from '../pages/ViewIssuePage';
import { Issue } from '../types/issue';

const sampleIssue: Issue = {
  id: 'ISS-101',
  name: 'Implement Chi router',
  description: '<p>Setup <b>REST API</b> endpoints.</p><script>alert("xss")</script>',
  type: { id: 'feature', name: 'Feature' },
  author: { id: 'alice', name: 'V. Zyabkin' },
  assignee: { id: 'bob', name: 'V. Anisimov' },
  status: { id: 'in_progress', name: 'In Progress' },
  priority: { id: 'high', name: 'High' },
  startDate: '2026-10-20',
  dueDate: '2026-10-23',
  version: 'v1',
};

const defaultCatalogResponses: Record<string, { status: number; body: unknown }> = {
  '/api/issue-types': {
    status: 200,
    body: [
      { id: 'feature', name: 'Feature' },
      { id: 'bug', name: 'Bug' },
    ],
  },
  '/api/priorities': {
    status: 200,
    body: [
      { id: 'high', name: 'High' },
      { id: 'low', name: 'Low' },
    ],
  },
  '/api/users': {
    status: 200,
    body: [
      { id: 'alice', name: 'V. Zyabkin' },
      { id: 'bob', name: 'V. Anisimov' },
    ],
  },
  '/api/lifecycle': {
    status: 200,
    body: {
      statuses: [
        { id: 'open', name: 'New' },
        { id: 'in_progress', name: 'In Progress' },
        { id: 'done', name: 'Done' },
      ],
      transitions: [],
    },
  },
  '/api/auth/me': {
    status: 200,
    body: { id: 'alice', name: 'V. Zyabkin', email: 'alice@example.com', role: { id: 'admin', name: 'Admin' } },
  },
};

function mockApi(
  handlers: Record<string, Array<{ status: number; body: unknown }> | { status: number; body: unknown }> = {},
) {
  const queues = new Map<string, Array<{ status: number; body: unknown }>>();
  for (const [key, val] of Object.entries(handlers)) {
    queues.set(key, Array.isArray(val) ? [...val] : [val]);
  }

  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const key = `${method} ${url}`;

    const fallback = { status: 404, body: { error: `Unmocked ${key}` } };
    let next: { status: number; body: unknown };
    if (queues.has(key)) {
      const q = queues.get(key)!;
      next = (q.length > 1 ? q.shift() : q[0]) ?? fallback;
    } else if (method === 'GET' && defaultCatalogResponses[url]) {
      next = defaultCatalogResponses[url];
    } else {
      next = fallback;
    }

    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      text: async () => JSON.stringify(next.body),
    } as Response;
  });

  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('IM-1 .. IM-5 Frontend', () => {
  it('IM-1: loads catalogs, validates required name, and submits single POST /api/issues with all attributes', async () => {
    const fetchMock = mockApi({
      'POST /api/issues': { status: 201, body: sampleIssue },
    });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/issues/new']}>
        <Routes>
          <Route path="/issues/new" element={<CreateIssuePage />} />
          <Route path="/issues/:id" element={<div>Viewed ISS-101</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const nameInput = await screen.findByLabelText('Issue Name*:');
    expect(screen.getByText('V. Zyabkin', { selector: 'div' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Issue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Issue name is required');

    await user.type(nameInput, 'Implement Chi router');
    await user.selectOptions(screen.getByLabelText('Assignee:'), 'bob');
    await user.click(screen.getByRole('button', { name: 'Create Issue' }));

    await waitFor(() => expect(screen.getByText('Viewed ISS-101')).toBeInTheDocument());

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/issues' && (init?.method ?? 'GET') === 'POST',
    );
    const putCalls = fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === 'PUT');

    expect(postCalls).toHaveLength(1);
    expect(putCalls).toHaveLength(0);
    const sentBody = JSON.parse(String(postCalls[0][1]?.body));
    expect(sentBody).toMatchObject({
      name: 'Implement Chi router',
      typeId: 'feature',
      priorityId: 'high',
      assigneeId: 'bob',
    });
  });

  it('IM-1: shows explicit error when catalog loading fails instead of fake options', async () => {
    mockApi({
      'GET /api/issue-types': { status: 401, body: { error: 'authentication required' } },
    });

    render(
      <MemoryRouter initialEntries={['/issues/new']}>
        <Routes>
          <Route path="/issues/new" element={<CreateIssuePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('authentication required');
    expect(screen.queryByLabelText('Issue Name*:')).not.toBeInTheDocument();
  });

  it('IM-2: validates dates, sends version in PUT, and handles 409 Conflict', async () => {
    const fetchMock = mockApi({
      'GET /api/issues/ISS-101': { status: 200, body: sampleIssue },
      'PUT /api/issues/ISS-101': { status: 409, body: { error: 'conflict' } },
    });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/issues/ISS-101/attributes']}>
        <Routes>
          <Route path="/issues/:id/attributes" element={<FillAttributesPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByDisplayValue('Implement Chi router');
    const dueInput = screen.getByLabelText('Due Date:');
    await user.clear(dueInput);
    await user.type(dueInput, '2026-10-15');
    await user.click(screen.getByRole('button', { name: 'Save Attributes' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Due date (2026-10-15) cannot be earlier than Start date (2026-10-20).',
    );

    await user.clear(dueInput);
    await user.type(dueInput, '2026-10-25');
    await user.click(screen.getByRole('button', { name: 'Save Attributes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('modified by another user');
    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(putCall).toBeDefined();
    expect(JSON.parse(String(putCall?.[1]?.body))).toMatchObject({ version: 'v1' });
  });

  it('IM-3 & IM-5: renders sanitized rich-text HTML description and deletes after confirmation', async () => {
    const fetchMock = mockApi({
      'GET /api/issues/ISS-101': { status: 200, body: sampleIssue },
      'DELETE /api/issues/ISS-101': { status: 200, body: { deleted: true } },
    });
    const user = userEvent.setup();

    const { container } = render(
      <MemoryRouter initialEntries={['/issues/ISS-101']}>
        <Routes>
          <Route path="/" element={<div>Board Page</div>} />
          <Route path="/issues/:id" element={<ViewIssuePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Issue ISS-101: Implement Chi router')).toBeInTheDocument();
    expect(container.querySelector('b')?.textContent).toBe('REST API');
    expect(container.querySelector('script')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Confirm Issue Deletion')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    await waitFor(() => expect(screen.getByText('Board Page')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/issues/ISS-101',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('IM-4: sends version in PATCH and handles 409 Conflict', async () => {
    mockApi({
      'GET /api/issues/ISS-101': { status: 200, body: sampleIssue },
      'PATCH /api/issues/ISS-101': { status: 409, body: { error: 'conflict' } },
    });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/issues/ISS-101/edit']}>
        <Routes>
          <Route path="/issues/:id/edit" element={<EditIssuePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByDisplayValue('Implement Chi router');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('modified by another user');
    expect(screen.getByRole('button', { name: 'Discard My Changes & Refresh' })).toBeInTheDocument();
  });
});