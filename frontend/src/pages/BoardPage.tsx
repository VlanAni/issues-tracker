import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listSprints, queryBoard } from '../api/workflow';
import { useMeta } from '../hooks/useMeta';
import { ApiError, Issue, Ref } from '../types/issue';
import { SortAttribute, SortDirection } from '../types/workflow';
import styles from './BoardPage.module.css';
import formStyles from './IssueForm.module.css';
import tableStyles from './ViewIssuePage.module.css';

const PRIORITY_WEIGHT: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function compareIssues(a: Issue, b: Issue, attribute: SortAttribute, direction: SortDirection): number {
  if (!attribute) return 0;
  const mul = direction === 'desc' ? -1 : 1;

  if (attribute === 'priority') {
    const na = a.priority?.name?.trim() ?? '';
    const nb = b.priority?.name?.trim() ?? '';
    if (!na && !nb) return 0;
    if (!na) return 1;
    if (!nb) return -1;
    const wa = PRIORITY_WEIGHT[na.toLowerCase()];
    const wb = PRIORITY_WEIGHT[nb.toLowerCase()];
    if (wa !== undefined && wb !== undefined) return (wa - wb) * mul;
    return na.toLowerCase().localeCompare(nb.toLowerCase()) * mul;
  }

  if (attribute === 'startDate') {
    const da = a.startDate?.trim() ?? '';
    const db = b.startDate?.trim() ?? '';
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da.localeCompare(db) * mul;
  }

  if (attribute === 'dueDate') {
    const da = a.dueDate?.trim() ?? '';
    const db = b.dueDate?.trim() ?? '';
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da.localeCompare(db) * mul;
  }

  const na = a.name.trim().toLowerCase();
  const nb = b.name.trim().toLowerCase();
  if (!na && !nb) return 0;
  if (!na) return 1;
  if (!nb) return -1;
  return na.localeCompare(nb) * mul;
}

export function BoardPage() {
  const navigate = useNavigate();
  const meta = useMeta();

  const [sprints, setSprints] = useState<Ref[]>([]);
  const [columns, setColumns] = useState<Record<string, Issue[]>>({});
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);

  // Draft controls
  const [sprintId, setSprintId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [sortAttribute, setSortAttribute] = useState<SortAttribute>('');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [viewMode, setViewMode] = useState<'columns' | 'table'>('columns');

  // Active applied filters (for server query + summary banner)
  const [appliedSprintId, setAppliedSprintId] = useState('');
  const [appliedAssigneeId, setAppliedAssigneeId] = useState('');
  const [appliedTypeId, setAppliedTypeId] = useState('');
  const [appliedAttr, setAppliedAttr] = useState<SortAttribute>('');
  const [appliedDir, setAppliedDir] = useState<SortDirection>('asc');

  const fetchBoard = useCallback(
    async (params: {
      sprintId: string;
      assigneeId: string;
      attribute: SortAttribute;
      direction: SortDirection;
    }) => {
      setLoadingBoard(true);
      setBoardError(null);
      try {
        const res = await queryBoard({
          sprintId: params.sprintId || undefined,
          assigneeId: params.assigneeId || undefined,
          attribute: params.attribute || undefined,
          direction: params.attribute ? params.direction : undefined,
        });
        setColumns(res.columns ?? {});
      } catch (err) {
        setBoardError(err instanceof ApiError ? err.message : 'Failed to load board');
      } finally {
        setLoadingBoard(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    listSprints()
      .then((list) => {
        if (active) setSprints(list ?? []);
      })
      .catch(() => {
        // Ошибку загрузки каталогов/авторизации уже покажет meta.error или boardError
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void fetchBoard({
      sprintId: appliedSprintId,
      assigneeId: appliedAssigneeId,
      attribute: appliedAttr,
      direction: appliedDir,
    });
  }, [fetchBoard, appliedSprintId, appliedAssigneeId, appliedAttr, appliedDir]);

  const handleApplyFilter = () => {
    setAppliedSprintId(sprintId);
    setAppliedAssigneeId(assigneeId);
    setAppliedTypeId(typeId);
    setAppliedAttr(sortAttribute);
    setAppliedDir(sortDirection);
  };

  const handleReset = () => {
    setSprintId('');
    setAssigneeId('');
    setTypeId('');
    setSortAttribute('');
    setSortDirection('asc');
    setAppliedSprintId('');
    setAppliedAssigneeId('');
    setAppliedTypeId('');
    setAppliedAttr('');
    setAppliedDir('asc');
  };

  // Применяем клиентский фильтр Type поверх серверного результата
  const filteredColumns = useMemo(() => {
    const out: Record<string, Issue[]> = {};
    for (const [statusName, list] of Object.entries(columns)) {
      out[statusName] = appliedTypeId ? list.filter((i) => i.type.id === appliedTypeId) : list;
    }
    return out;
  }, [columns, appliedTypeId]);

  const orderedStatusNames = useMemo(() => {
    const names = meta.statuses.map((s) => s.name);
    for (const colName of Object.keys(filteredColumns)) {
      if (!names.includes(colName)) names.push(colName);
    }
    return names;
  }, [meta.statuses, filteredColumns]);

  const allVisibleIssues = useMemo(() => {
    const flat = orderedStatusNames.flatMap((name) => filteredColumns[name] ?? []);
    if (!appliedAttr) return flat;
    return [...flat].sort((a, b) => compareIssues(a, b, appliedAttr, appliedDir));
  }, [orderedStatusNames, filteredColumns, appliedAttr, appliedDir]);

  const hasActiveFilters = Boolean(appliedSprintId || appliedAssigneeId || appliedTypeId);

  const filterSummaryParts: string[] = [];
  if (appliedSprintId) {
    const s = sprints.find((x) => x.id === appliedSprintId);
    filterSummaryParts.push(`Sprint = ${s?.name ?? appliedSprintId}`);
  }
  if (appliedAssigneeId) {
    const u = meta.users.find((x) => x.id === appliedAssigneeId);
    filterSummaryParts.push(`Assignee = ${u?.name ?? appliedAssigneeId}`);
  }
  if (appliedTypeId) {
    const t = meta.types.find((x) => x.id === appliedTypeId);
    filterSummaryParts.push(`Type = ${t?.name ?? appliedTypeId}`);
  }

  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Primary navigation">
        <div className={styles.navLinks}>
          <span className={styles.brand}>IssueTrack</span>
          <Link to="/">Boards</Link>
          <Link to="/sprints">Sprints</Link>
          <Link to="/lifecycle">Lifecycle Settings</Link>
        </div>
        {meta.currentUserName && <span className={styles.userBadge}>{meta.currentUserName}</span>}
      </nav>

      {/* WO-4 & WO-5 Filter and Sort Bar */}
      <section className={styles.toolbar} aria-label="Board filters and sorting">
        <label className={styles.controlGroup}>
          Sprint:
          <select
            aria-label="Sprint"
            className={formStyles.select}
            value={sprintId}
            onChange={(e) => setSprintId(e.target.value)}
          >
            <option value="">All Sprints</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.controlGroup}>
          Assignee:
          <select
            aria-label="Assignee"
            className={formStyles.select}
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          >
            <option value="">All Assignees</option>
            {meta.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.controlGroup}>
          Type:
          <select
            aria-label="Type"
            className={formStyles.select}
            value={typeId}
            onChange={(e) => setTypeId(e.target.value)}
          >
            <option value="">All Types</option>
            {meta.types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.controlGroup}>
          Sort Attribute:
          <select
            aria-label="Sort Attribute"
            className={formStyles.select}
            value={sortAttribute}
            onChange={(e) => setSortAttribute(e.target.value as SortAttribute)}
          >
            <option value="">Default</option>
            <option value="priority">Priority</option>
            <option value="startDate">Start Date</option>
            <option value="dueDate">Due Date</option>
            <option value="name">Name</option>
          </select>
        </label>

        <label className={styles.controlGroup}>
          Direction:
          <select
            aria-label="Direction"
            className={formStyles.select}
            value={sortDirection}
            onChange={(e) => setSortDirection(e.target.value as SortDirection)}
            disabled={!sortAttribute}
          >
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </label>

        <button type="button" className={formStyles.primaryBtn} onClick={handleApplyFilter}>
          Apply Filter &amp; Sort
        </button>
        <button type="button" className={formStyles.btn} onClick={handleReset}>
          Reset
        </button>
        <button
          type="button"
          className={formStyles.btn}
          onClick={() => setViewMode((m) => (m === 'columns' ? 'table' : 'columns'))}
        >
          {viewMode === 'columns' ? 'Sorted Table View' : 'Board Columns View'}
        </button>
        <button type="button" className={formStyles.btn} onClick={() => navigate('/issues/new')}>
          + Create Issue
        </button>
      </section>

      {hasActiveFilters && (
        <p className={styles.summary}>
          Showing {allVisibleIssues.length} matching issue(s) for {filterSummaryParts.join(', ')}:
        </p>
      )}

      {(boardError || meta.error) && (
        <div className={formStyles.errorBox} role="alert">
          {boardError ?? meta.error}{' '}
          <button
            type="button"
            className={formStyles.btn}
            onClick={() => {
              meta.reload();
              void fetchBoard({
                sprintId: appliedSprintId,
                assigneeId: appliedAssigneeId,
                attribute: appliedAttr,
                direction: appliedDir,
              });
            }}
          >
            Retry
          </button>
        </div>
      )}

      {loadingBoard && !boardError && <div className={styles.emptyBoard}>Loading board...</div>}

      {!loadingBoard && !boardError && allVisibleIssues.length === 0 && (
        <div className={styles.emptyBoard} role="status">
          No issues found.
        </div>
      )}

      {/* WO-3 & WO-4: Columns View */}
      {!loadingBoard && !boardError && viewMode === 'columns' && orderedStatusNames.length > 0 && (
        <section className={styles.columns} aria-label="Task board">
          {orderedStatusNames.map((statusName) => {
            const items = filteredColumns[statusName] ?? [];
            return (
              <div key={statusName} className={styles.column}>
                <div className={styles.columnHeader}>
                  {statusName} ({items.length})
                </div>
                <div className={styles.columnBody}>
                  {items.length === 0 ? (
                    <span className={styles.emptyCol}>No issues</span>
                  ) : (
                    items.map((issue) => (
                      <article key={issue.id} className={styles.issueCard}>
                        <div className={styles.issueTitle}>
                          {issue.id}: {issue.name}
                        </div>
                        <div>
                          Type: {issue.type.name} / Prio: {issue.priority.name}
                        </div>
                        <div>Assignee: {issue.assignee ? issue.assignee.name : 'Unassigned'}</div>
                        <div>Due: {issue.dueDate ?? '—'}</div>
                        <button
                          type="button"
                          className={formStyles.btn}
                          onClick={() => navigate(`/issues/${issue.id}`)}
                        >
                          Open {issue.id}
                        </button>
                      </article>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* WO-5: Sorted Table View */}
      {!loadingBoard && !boardError && viewMode === 'table' && allVisibleIssues.length > 0 && (
        <section className={styles.tableCard} aria-label="Sorted issues table">
          <table className={tableStyles.metaTable}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Issue ID &amp; Name</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Start Date</th>
                <th>Due Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {allVisibleIssues.map((issue, idx) => (
                <tr key={issue.id}>
                  <td>{idx + 1}</td>
                  <td>
                    {issue.id}: {issue.name}
                  </td>
                  <td>{issue.status.name}</td>
                  <td>{issue.priority.name}</td>
                  <td>{issue.startDate}</td>
                  <td>{issue.dueDate ?? '—'}</td>
                  <td>
                    <button
                      type="button"
                      className={formStyles.btn}
                      onClick={() => navigate(`/issues/${issue.id}`)}
                    >
                      Open {issue.id}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}