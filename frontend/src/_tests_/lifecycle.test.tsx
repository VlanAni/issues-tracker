import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LifecyclePage } from '../pages/LifecyclePage';
import { ViewIssuePage } from '../pages/ViewIssuePage';

const open = { id: 'open', name: 'Open' };
const done = { id: 'done', name: 'Done' };
const review = { id: 'STS-3', name: 'Review' };
const qa = { id: 'qa', name: 'QA' };
const rule = { from: open, to: done, allowAuthor: true, allowedRoles: [qa] };
const issue = {
  id: 'ISS-1', name: 'Broken build', status: open, version: 'v1', author: qa,
  assignee: null, priority: { name: 'High' }, type: { name: 'Bug' }, startDate: '2026-01-01',
};

function setup(path = '/lifecycle', overrides: Record<string, [number, unknown]> = {}) {
  const routes: Record<string, [number, unknown]> = {
    'GET /api/auth/me': [200, { name: 'Admin', permissions: ['CONFIGURE_LIFECYCLE'] }],
    'GET /api/lifecycle': [200, { statuses: [open, done, review], transitions: [rule] }],
    'GET /api/roles': [200, [qa]], 'GET /api/issue-types': [200, []],
    'GET /api/priorities': [200, []], 'GET /api/users': [200, []],
    'GET /api/issues/ISS-1': [200, issue], ...overrides,
  };
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const key = (init?.method ?? 'GET') + ' ' + url;
    const [status, body] = routes[key] ?? [404, { error: 'Unexpected request ' + key }];
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/lifecycle" element={<LifecyclePage />} />
    <Route path="/issues/:id" element={<ViewIssuePage />} />
  </Routes></MemoryRouter>);
  return { fetch, user: userEvent.setup() };
}

afterEach(() => vi.unstubAllGlobals());

it('LC-1 registers the trimmed name and displays the server-assigned ID', async () => {
  const { user, fetch } = setup('/lifecycle', { 'POST /api/statuses': [201, { id: 'STS-9', name: 'Blocked' }] });
  expect(await screen.findByRole('button', { name: 'Add Status' })).toBeDisabled();
  await user.type(screen.getByLabelText('Status name'), ' Blocked ');
  await user.click(screen.getByText('Add Status'));
  expect(await screen.findByText('STS-9')).toBeVisible();
  expect(fetch).toHaveBeenCalledWith('/api/statuses', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ name: 'Blocked' }),
  }));
});

it('LC-1 keeps the name for correction when the server rejects a duplicate', async () => {
  const { user } = setup('/lifecycle', { 'POST /api/statuses': [409, { error: 'Status already exists' }] });
  await user.type(await screen.findByLabelText('Status name'), 'Open');
  await user.click(screen.getByText('Add Status'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Status already exists');
  expect(screen.getByLabelText('Status name')).toHaveValue('Open');
});

it('LC-2 creates a directed edge and opens LC-3 with its stored rule', async () => {
  const transition = { from: done, to: review, allowedRoles: [], allowAuthor: false };
  const { user, fetch } = setup('/lifecycle', { 'POST /api/transitions': [201, transition] });
  await user.selectOptions(await screen.findByLabelText('Source status'), 'done');
  const target = screen.getByLabelText('Target status');
  expect(within(target).getByRole('option', { name: 'Done' })).toBeDisabled();
  await user.selectOptions(target, 'STS-3');
  await user.click(screen.getByText('Create Transition'));
  expect(await screen.findByText('Rule for Done → Review')).toBeVisible();
  expect(fetch).toHaveBeenCalledWith('/api/transitions', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ fromId: 'done', toId: 'STS-3' }),
  }));
});

it('LC-2 shows a rejected duplicate edge and keeps the graph intact', async () => {
  const { user } = setup('/lifecycle', { 'POST /api/transitions': [409, { error: 'Transition already exists' }] });
  await user.selectOptions(await screen.findByLabelText('Source status'), 'open');
  await user.selectOptions(screen.getByLabelText('Target status'), 'done');
  await user.click(screen.getByText('Create Transition'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Transition already exists');
  expect(screen.getAllByText('Edit Rule')).toHaveLength(1);
});

it('LC-3 loads stored grants and replaces them, including revoking every grant', async () => {
  const { user, fetch } = setup('/lifecycle', {
    'PUT /api/transitions/open/done': [200, { ...rule, allowedRoles: [], allowAuthor: false }],
  });
  await user.click(await screen.findByText('Edit Rule'));
  expect(screen.getByLabelText('Issue author')).toBeChecked();
  expect(screen.getByLabelText('QA')).toBeChecked();
  await user.click(screen.getByLabelText('QA'));
  await user.click(screen.getByLabelText('Issue author'));
  await user.click(screen.getByText('Save Rule'));
  expect(await screen.findByText('Nobody')).toBeVisible();
  expect(fetch).toHaveBeenCalledWith('/api/transitions/open/done', expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ roleIds: [], allowAuthor: false }),
  }));
});

it('LC-3 cancels a draft without changing the saved grants', async () => {
  const { user, fetch } = setup();
  await user.click(await screen.findByText('Edit Rule'));
  await user.click(screen.getByLabelText('QA'));
  await user.click(screen.getByText('Cancel'));
  expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  await user.click(screen.getByText('Edit Rule'));
  expect(screen.getByLabelText('QA')).toBeChecked();
});

it('LC-3 keeps the rule editor open when a selected role becomes invalid', async () => {
  const { user } = setup('/lifecycle', {
    'PUT /api/transitions/open/done': [422, { error: 'validation failed', fields: { roleIds: 'unknown role' } }],
  });
  await user.click(await screen.findByText('Edit Rule'));
  await user.click(screen.getByText('Save Rule'));
  expect(await screen.findByRole('alert')).toHaveTextContent('roleIds: unknown role');
  expect(screen.getByLabelText('QA')).toBeChecked();
});

it('hides configuration controls for a user without configuration permission', async () => {
  setup('/lifecycle', { 'GET /api/auth/me': [200, { permissions: ['VIEW_ISSUE'] }] });
  expect(await screen.findByRole('alert')).toHaveTextContent('permission is required');
  expect(screen.queryByText('Add Status')).toBeNull();
});

it('LC-4 offers outgoing edges and displays the committed status and version', async () => {
  const { user, fetch } = setup('/issues/ISS-1', {
    'POST /api/issues/ISS-1/status': [200, { ...issue, version: 'v2', status: done }],
  });
  const status = await screen.findByRole('combobox', { name: 'Status' });
  expect(within(status).queryByText('Review')).toBeNull();
  await user.selectOptions(status, 'done');
  await user.click(screen.getByText('Apply New Status'));
  expect(await screen.findByRole('status')).toHaveTextContent('Status changed to Done');
  expect(status).toHaveValue('done');
  expect(screen.getByText('v2')).toBeVisible();
  expect(fetch).toHaveBeenCalledWith('/api/issues/ISS-1/status', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ statusId: 'done', version: 'v1' }),
  }));
});

it.each([
  [403, 'access denied'],
  [409, 'this status transition is not allowed'],
  [409, 'the issue was changed by someone else, reload it and try again'],
] as const)('LC-5/LC-4 shows the server decision (%s, %s) and restores the saved status', async (code, error) => {
  const { user } = setup('/issues/ISS-1', { 'POST /api/issues/ISS-1/status': [code, { error }] });
  const status = await screen.findByLabelText('Status');
  await user.selectOptions(status, 'done');
  await user.click(screen.getByText('Apply New Status'));
  expect(await screen.findByRole('alert')).toHaveTextContent(error);
  expect(status).toHaveValue('open');
  expect(screen.getByText('v1')).toBeVisible();
  await user.click(screen.getByText('Reload'));
  expect(await screen.findByLabelText('Status')).toHaveValue('open');
  expect(screen.queryByRole('alert')).toBeNull();
});
