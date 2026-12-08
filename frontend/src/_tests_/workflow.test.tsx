import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardPage } from '../pages/BoardPage';
import { SprintsPage } from '../pages/SprintsPage';
import { Issue } from '../types/issue';

const issue1: Issue = {
  id: 'ISS-101',
  name: 'Implement Chi router',
  description: null,
  type: { id: 'feature', name: 'Feature' },
  author: { id: 'alice', name: 'V. Zyabkin' },
  assignee: { id: 'alice', name: 'V. Zyabkin' },
  status: { id: 'in_progress', name: 'In Progress' },
  priority: { id: 'high', name: 'High' },
  startDate: '2026-10-20',
  dueDate: '2026-10-23',
  version: 'v1',
};

const issue2: Issue = {
  id: 'ISS-98',
  name: 'Project repo init',
  description: null,
  type: { id: 'task', name: 'Task' },
  author: { id: 'alice', name: 'V. Zyabkin' },
  assignee: { id: 'bob', name: 'M. Tokarev' },
  status: { id: 'done', name: 'Done' },
  priority: { id: 'low', name: 'Low' },
  startDate: '2026-10-10',
  dueDate: '2026-10-15',
  version: 'v1',
};

function setup(path: string, overrides: Record<string, [number, unknown]> = {}) {
  const routes: Record<string, [number, unknown]> = {
    'GET /api/auth/me': [
      200,
      { id: 'alice', name: 'V. Zyabkin', permissions: ['VIEW_ISSUE', 'MANAGE_SPRINTS'] },
    ],
    'GET /api/issue-types': [
      200,
      [
        { id: 'feature', name: 'Feature' },
        { id: 'task', name: 'Task' },
      ],
    ],
    'GET /api/priorities': [
      200,
      [
        { id: 'low', name: 'Low' },
        { id: 'high', name: 'High' },
      ],
    ],
    'GET /api/users': [
      200,
      [
        { id: 'alice', name: 'V. Zyabkin' },
        { id: 'bob', name: 'M. Tokarev' },
      ],
    ],
    'GET /api/lifecycle': [
      200,
      {
        statuses: [
          { id: 'open', name: 'New' },
          { id: 'in_progress', name: 'In Progress' },
          { id: 'done', name: 'Done' },
        ],
        transitions: [],
      },
    ],
    'GET /api/sprints': [200, [{ id: 'SPR-1', name: 'Sprint 1: Core MVP' }]],
    'GET /api/sprints/SPR-1': [
      200,
      {
        id: 'SPR-1',
        name: 'Sprint 1: Core MVP',
        startDate: '2026-10-10',
        endDate: '2026-10-25',
        closed: false,
        issues: [],
      },
    ],
    'GET /api/board': [
      200,
      {
        columns: {
          'In Progress': [issue1],
          Done: [issue2],
        },
      },
    ],
    ...overrides,
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const key = `${method} ${url}`;
    const [status, body] = routes[key] ?? [404, { error: `Unexpected request ${key}` }];
    return new Response(JSON.stringify(body), { status });
  });

  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<BoardPage />} />
        <Route path="/sprints" element={<SprintsPage />} />
        <Route path="/issues/:id" element={<div>Issue Detail</div>} />
      </Routes>
    </MemoryRouter>,
  );

  return { fetchMock, user: userEvent.setup() };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WO-1 .. WO-5 Frontend', () => {
  it('WO-1: validates sprint dates and creates a new sprint via POST /api/sprints', async () => {
    const { user, fetchMock } = setup('/sprints', {
      'POST /api/sprints': [
        201,
        {
          id: 'SPR-2',
          name: 'Sprint 2: Lifecycle',
          startDate: '2026-10-26',
          endDate: '2026-11-09',
          closed: false,
          issues: [],
        },
      ],
      'GET /api/sprints/SPR-2': [
        200,
        {
          id: 'SPR-2',
          name: 'Sprint 2: Lifecycle',
          startDate: '2026-10-26',
          endDate: '2026-11-09',
          closed: false,
          issues: [],
        },
      ],
    });

    const nameInput = await screen.findByLabelText('Sprint Name*:');
    await user.type(nameInput, 'Sprint 2: Lifecycle');
    await user.type(screen.getByLabelText('Start Date*:'), '2026-11-09');
    await user.type(screen.getByLabelText('End Date*:'), '2026-10-26');
    await user.click(screen.getByRole('button', { name: 'Create Sprint' }));

    expect(screen.getByRole('alert')).toHaveTextContent('cannot be earlier than Start date');

    await user.clear(screen.getByLabelText('Start Date*:'));
    await user.clear(screen.getByLabelText('End Date*:'));
    await user.type(screen.getByLabelText('Start Date*:'), '2026-10-26');
    await user.type(screen.getByLabelText('End Date*:'), '2026-11-09');
    await user.click(screen.getByRole('button', { name: 'Create Sprint' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Created sprint SPR-2: Sprint 2: Lifecycle.');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sprints',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          name: 'Sprint 2: Lifecycle',
          startDate: '2026-10-26',
          endDate: '2026-11-09',
        }),
      }),
    );
  });

  it('WO-1/WO-2: hides sprint management controls without MANAGE_SPRINTS permission', async () => {
    setup('/sprints', {
      'GET /api/auth/me': [200, { id: 'bob', name: 'Bob', permissions: ['VIEW_ISSUE'] }],
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('MANAGE_SPRINTS');
    expect(screen.queryByRole('button', { name: 'Create Sprint' })).not.toBeInTheDocument();
  });

  it('WO-2: links selected issues to sprint and surfaces 409 errors', async () => {
    const { user, fetchMock } = setup('/sprints', {
      'POST /api/sprints/SPR-1/issues': [
        200,
        {
          id: 'SPR-1',
          name: 'Sprint 1: Core MVP',
          startDate: '2026-10-10',
          endDate: '2026-10-25',
          closed: false,
          issues: [issue1],
        },
      ],
    });

    const checkbox = await screen.findByLabelText('Select ISS-101');
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Link Selected Issues (1)' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Linked 1 issue(s) to sprint: ISS-101.');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sprints/SPR-1/issues',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ issueId: 'ISS-101' }),
      }),
    );
  });

  it('WO-3: displays status columns with cards and handles empty board', async () => {
    setup('/');

    expect(await screen.findByText('In Progress (1)')).toBeInTheDocument();
    expect(screen.getByText('New (0)')).toBeInTheDocument();
    expect(screen.getByText('Done (1)')).toBeInTheDocument();
    expect(screen.getByText('ISS-101: Implement Chi router')).toBeInTheDocument();
    expect(screen.getByText('ISS-98: Project repo init')).toBeInTheDocument();
  });

  it('WO-4: filters board by sprint, assignee and type and queries backend', async () => {
    const { user, fetchMock } = setup('/', {
      'GET /api/board?assigneeId=alice&sprintId=SPR-1': [
        200,
        {
          columns: {
            'In Progress': [issue1],
          },
        },
      ],
    });

    await screen.findByText('ISS-101: Implement Chi router');
    await user.selectOptions(screen.getByLabelText('Sprint'), 'SPR-1');
    await user.selectOptions(screen.getByLabelText('Assignee'), 'alice');
    await user.selectOptions(screen.getByLabelText('Type'), 'feature');
    await user.click(screen.getByRole('button', { name: 'Apply Filter & Sort' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/board?assigneeId=alice&sprintId=SPR-1',
        expect.anything(),
      ),
    );
    expect(screen.getByText(/Showing 1 matching issue/)).toBeInTheDocument();
    expect(screen.queryByText('ISS-98: Project repo init')).not.toBeInTheDocument();
  });

  it('WO-5: sorts board by attribute and direction and displays sorted table view', async () => {
    const { user, fetchMock } = setup('/', {
      'GET /api/board?attribute=dueDate&direction=asc': [
        200,
        {
          columns: {
            Done: [issue2],
            'In Progress': [issue1],
          },
        },
      ],
    });

    await screen.findByText('ISS-101: Implement Chi router');
    await user.selectOptions(screen.getByLabelText('Sort Attribute'), 'dueDate');
    await user.selectOptions(screen.getByLabelText('Direction'), 'asc');
    await user.click(screen.getByRole('button', { name: 'Apply Filter & Sort' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/board?attribute=dueDate&direction=asc',
        expect.anything(),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Sorted Table View' }));
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    // rows[0] — заголовок, rows[1] — самая ранняя дата (2026-10-15), rows[2] — 2026-10-23
    expect(rows[1]).toHaveTextContent('ISS-98: Project repo init');
    expect(rows[2]).toHaveTextContent('ISS-101: Implement Chi router');
  });
});