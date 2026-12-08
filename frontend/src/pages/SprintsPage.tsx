import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api/request';
import { createSprint, getSprint, linkIssueToSprint, listSprints, queryBoard } from '../api/workflow';
import { ApiError, Issue, Ref } from '../types/issue';
import { Sprint } from '../types/workflow';
import formStyles from './IssueForm.module.css';
import styles from './SprintsPage.module.css';
import tableStyles from './ViewIssuePage.module.css';

function errorMessage(err: unknown): string {
  if (err instanceof ApiError && err.fields) {
    return Object.entries(err.fields)
      .map(([field, problem]) => `${field}: ${problem}`)
      .join('; ');
  }
  return err instanceof Error ? err.message : 'Request failed';
}

export function SprintsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const [sprints, setSprints] = useState<Ref[]>([]);
  const [allIssues, setAllIssues] = useState<Issue[]>([]);

  // WO-1 state
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createNotice, setCreateNotice] = useState('');

  // WO-2 state
  const [selectedSprintId, setSelectedSprintId] = useState('');
  const [sprintDetails, setSprintDetails] = useState<Sprint | null>(null);
  const [loadingSprint, setLoadingSprint] = useState(false);
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkNotice, setLinkNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    async function load() {
      const me = await request<{ permissions: string[] }>('/api/auth/me');
      if (!me.permissions.includes('MANAGE_SPRINTS')) {
        throw new Error('Sprint management permission (MANAGE_SPRINTS) is required.');
      }
      const [sprintList, board] = await Promise.all([listSprints(), queryBoard()]);
      if (!active) return;

      const flattened = Object.values(board.columns ?? {}).flat();
      setSprints(sprintList ?? []);
      setAllIssues(flattened);
      if (sprintList.length > 0) {
        setSelectedSprintId((prev) => (prev && sprintList.some((s) => s.id === prev) ? prev : sprintList[0].id));
      }
    }

    load()
      .catch((err) => {
        if (active) setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!selectedSprintId) {
      setSprintDetails(null);
      return;
    }
    let active = true;
    setLoadingSprint(true);
    setLinkError('');
    setSelectedIssueIds([]);

    getSprint(selectedSprintId)
      .then((details) => {
        if (active) setSprintDetails(details);
      })
      .catch((err) => {
        if (active) {
          setSprintDetails(null);
          setLinkError(errorMessage(err));
        }
      })
      .finally(() => {
        if (active) setLoadingSprint(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSprintId]);

  const handleCreateSprint = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreateNotice('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setCreateError('Sprint name is required.');
      return;
    }
    if (!startDate || !endDate) {
      setCreateError('Start date and End date are required.');
      return;
    }
    if (endDate < startDate) {
      setCreateError(`End date (${endDate}) cannot be earlier than Start date (${startDate}).`);
      return;
    }

    setCreating(true);
    try {
      const created = await createSprint({ name: trimmedName, startDate, endDate });
      setSprints((prev) => [{ id: created.id, name: created.name }, ...prev]);
      setSelectedSprintId(created.id);
      setSprintDetails(created);
      setName('');
      setStartDate('');
      setEndDate('');
      setCreateNotice(`Created sprint ${created.id}: ${created.name}.`);
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const toggleIssue = (issueId: string) => {
    setSelectedIssueIds((prev) =>
      prev.includes(issueId) ? prev.filter((id) => id !== issueId) : [...prev, issueId],
    );
  };

  const handleLinkSelected = async () => {
    if (!selectedSprintId || selectedIssueIds.length === 0 || linking) return;
    setLinking(true);
    setLinkError('');
    setLinkNotice('');

    const linked: string[] = [];
    const failures: string[] = [];
    let latestSprint = sprintDetails;

    for (const issueId of selectedIssueIds) {
      try {
        latestSprint = await linkIssueToSprint(selectedSprintId, issueId);
        linked.push(issueId);
      } catch (err) {
        failures.push(`${issueId}: ${errorMessage(err)}`);
      }
    }

    if (latestSprint) {
      setSprintDetails(latestSprint);
    }
    setSelectedIssueIds((prev) => prev.filter((id) => !linked.includes(id)));

    if (linked.length > 0) {
      setLinkNotice(`Linked ${linked.length} issue(s) to sprint: ${linked.join(', ')}.`);
    }
    if (failures.length > 0) {
      setLinkError(failures.join(' | '));
    }
    setLinking(false);
  };

  const linkedIds = new Set((sprintDetails?.issues ?? []).map((i) => i.id));
  const availableIssues = allIssues.filter((i) => !linkedIds.has(i.id));

  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Primary navigation">
        <span className={styles.brand}>IssueTrack</span>
        <Link to="/">Boards</Link>
        <Link to="/sprints">Sprints</Link>
        <Link to="/lifecycle">Lifecycle Settings</Link>
        <Link to="/issues/new">+ Create Issue</Link>
      </nav>

      {loading && <div className={styles.card}>Loading sprints...</div>}

      {!loading && loadError && (
        <div className={styles.card}>
          <div className={formStyles.errorBox} role="alert">
            {loadError}
          </div>
          <div className={formStyles.actions}>
            <button
              type="button"
              className={formStyles.btn}
              onClick={() => setAttempt((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {!loading && !loadError && (
        <>
          {/* WO-1: Create New Sprint */}
          <section className={styles.card} aria-labelledby="wo1-title">
            <h1 id="wo1-title" className={styles.header}>
              Create New Sprint (WO-1)
            </h1>
            <form onSubmit={handleCreateSprint} noValidate>
              <div className={formStyles.grid}>
                <label className={formStyles.label} htmlFor="sprint-name">
                  Sprint Name*:
                </label>
                <input
                  id="sprint-name"
                  className={formStyles.input}
                  type="text"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sprint 2: Lifecycle and Roles"
                />

                <label className={formStyles.label} htmlFor="sprint-start">
                  Start Date*:
                </label>
                <input
                  id="sprint-start"
                  className={formStyles.input}
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />

                <label className={formStyles.label} htmlFor="sprint-end">
                  End Date*:
                </label>
                <input
                  id="sprint-end"
                  className={formStyles.input}
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              {createError && (
                <div className={formStyles.errorBox} role="alert">
                  {createError}
                </div>
              )}
              {createNotice && (
                <div className={styles.notice} role="status">
                  {createNotice}
                </div>
              )}

              <div className={formStyles.actions}>
                <button
                  type="button"
                  className={formStyles.btn}
                  disabled={creating}
                  onClick={() => {
                    setName('');
                    setStartDate('');
                    setEndDate('');
                    setCreateError('');
                    setCreateNotice('');
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className={formStyles.primaryBtn} disabled={creating}>
                  {creating ? 'Creating...' : 'Create Sprint'}
                </button>
              </div>
            </form>
          </section>

          {/* WO-2: Link Issues to Sprint */}
          <section className={styles.card} aria-labelledby="wo2-title">
            <h2 id="wo2-title" className={styles.header}>
              Link Issues to Sprint (WO-2)
            </h2>

            {sprints.length === 0 ? (
              <p className={styles.muted}>No sprints yet. Create a sprint above first.</p>
            ) : (
              <>
                <div className={styles.sprintRow}>
                  <label className={formStyles.label} htmlFor="target-sprint">
                    Target Sprint:
                  </label>
                  <select
                    id="target-sprint"
                    className={formStyles.select}
                    value={selectedSprintId}
                    onChange={(e) => setSelectedSprintId(e.target.value)}
                  >
                    {sprints.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {sprintDetails && (
                    <span>
                      ({sprintDetails.startDate} to {sprintDetails.endDate ?? '—'})
                    </span>
                  )}
                  {sprintDetails?.closed && <span className={styles.badgeClosed}>Closed</span>}
                </div>

                {loadingSprint && <p className={styles.muted}>Loading sprint details...</p>}

                {sprintDetails && sprintDetails.issues.length > 0 && (
                  <p className={styles.muted}>
                    Already in sprint ({sprintDetails.issues.length}):{' '}
                    {sprintDetails.issues.map((i) => i.id).join(', ')}
                  </p>
                )}

                <h3 className={formStyles.sectionTitle}>Available Backlog Issues:</h3>
                {availableIssues.length === 0 ? (
                  <p className={styles.muted}>No available issues to link.</p>
                ) : (
                  <table className={tableStyles.metaTable}>
                    <thead>
                      <tr>
                        <th>Select</th>
                        <th>ID</th>
                        <th>Issue Name</th>
                        <th>Priority</th>
                        <th>Assignee</th>
                      </tr>
                    </thead>
                    <tbody>
                      {availableIssues.map((issue) => (
                        <tr key={issue.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${issue.id}`}
                              disabled={linking || Boolean(sprintDetails?.closed)}
                              checked={selectedIssueIds.includes(issue.id)}
                              onChange={() => toggleIssue(issue.id)}
                            />
                          </td>
                          <td>{issue.id}</td>
                          <td>{issue.name}</td>
                          <td>{issue.priority.name}</td>
                          <td>{issue.assignee ? issue.assignee.name : 'Unassigned'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {linkError && (
                  <div className={formStyles.errorBox} role="alert">
                    {linkError}
                  </div>
                )}
                {linkNotice && (
                  <div className={styles.notice} role="status">
                    {linkNotice}
                  </div>
                )}

                <div className={formStyles.actions}>
                  <button
                    type="button"
                    className={formStyles.btn}
                    disabled={linking || selectedIssueIds.length === 0}
                    onClick={() => {
                      setSelectedIssueIds([]);
                      setLinkError('');
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={formStyles.primaryBtn}
                    disabled={linking || Boolean(sprintDetails?.closed) || selectedIssueIds.length === 0}
                    onClick={() => void handleLinkSelected()}
                  >
                    {linking ? 'Linking...' : `Link Selected Issues (${selectedIssueIds.length})`}
                  </button>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </main>
  );
}