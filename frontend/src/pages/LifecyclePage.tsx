import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createStatus, createTransition, Lifecycle, saveRules, Transition } from '../api/lifecycle';
import { request } from '../api/request';
import { ApiError, Ref } from '../types/issue';
import styles from './IssueForm.module.css';
import table from './ViewIssuePage.module.css';

function message(error: unknown) {
  if (error instanceof ApiError && error.fields) {
    return Object.entries(error.fields).map(([field, problem]) => field + ': ' + problem).join(', ');
  }
  return error instanceof Error ? error.message : 'Request failed';
}

export function LifecyclePage() {
  const [graph, setGraph] = useState<Lifecycle | null>(null);
  const [roles, setRoles] = useState<Ref[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editing, setEditing] = useState<Transition | null>(null);
  const [allowed, setAllowed] = useState<string[]>([]);
  const [author, setAuthor] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const me = await request<{ permissions: string[] }>('/api/auth/me');
      if (!me.permissions.includes('CONFIGURE_LIFECYCLE')) {
        throw new Error('Lifecycle configuration permission is required.');
      }
      const [lifecycle, roleList] = await Promise.all([
        request<Lifecycle>('/api/lifecycle'), request<Ref[]>('/api/roles'),
      ]);
      if (active) {
        setGraph(lifecycle);
        setRoles(roleList);
      }
    }
    load().catch(err => { if (active) setError(message(err)); });
    return () => { active = false; };
  }, [attempt]);

  async function submit(action: () => Promise<string>) {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      setNotice(await action());
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  function edit(rule: Transition) {
    setEditing(rule);
    setAllowed(rule.allowedRoles.map(role => role.id));
    setAuthor(rule.allowAuthor);
    setError('');
    setNotice('');
  }

  return (
    <main className={styles.card}>
      <Link to="/">Back to Home</Link>
      <h1 className={styles.header}>Lifecycle Settings</h1>
      {error && <p role="alert" className={styles.errorBox}>{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!graph && (error
        ? <button className={styles.btn} onClick={() => { setError(''); setAttempt(n => n + 1); }}>Retry</button>
        : <p>Loading lifecycle…</p>)}
      {graph && <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0 }}>
        <h2 className={styles.sectionTitle}>Statuses</h2>
        <table className={table.metaTable}>
          <thead><tr><th>Status ID</th><th>Status name</th></tr></thead>
          <tbody>{graph.statuses.map(status => <tr key={status.id}><td>{status.id}</td><td>{status.name}</td></tr>)}</tbody>
        </table>
        <form className={styles.actions} onSubmit={event => {
          event.preventDefault();
          void submit(async () => {
            const status = await createStatus(name.trim());
            setGraph({ ...graph, statuses: [...graph.statuses, status] });
            setName('');
            return 'Added status ' + status.name + '.';
          });
        }}>
          <label>Status name <input className={styles.input} value={name} onChange={e => setName(e.target.value)} required /></label>
          <button className={styles.btn} disabled={!name.trim()}>Add Status</button>
        </form>

        <h2 className={styles.sectionTitle}>Allowed transitions</h2>
        <table className={table.metaTable}>
          <thead><tr><th>Source</th><th>Target</th><th>Allowed roles or author</th><th>Action</th></tr></thead>
          <tbody>{graph.transitions.map(rule => <tr key={JSON.stringify([rule.from.id, rule.to.id])}>
            <td>{rule.from.name}</td><td>{rule.to.name}</td>
            <td>{[...rule.allowedRoles.map(role => role.name), ...(rule.allowAuthor ? ['Issue author'] : [])].join(', ') || 'Nobody'}</td>
            <td><button className={styles.btn} onClick={() => edit(rule)}>Edit Rule</button></td>
          </tr>)}</tbody>
        </table>
        <form className={styles.section} onSubmit={event => {
          event.preventDefault();
          void submit(async () => {
            const rule = await createTransition(from, to);
            setGraph({ ...graph, transitions: [...graph.transitions, rule] });
            edit(rule);
            return 'Transition created.';
          });
        }}>
          <div className={styles.grid}>
            <label htmlFor="source">Source status</label>
            <select className={styles.select} id="source" value={from} onChange={e => setFrom(e.target.value)}>
              <option value="">Select source</option>
              {graph.statuses.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <label htmlFor="target">Target status</label>
            <select className={styles.select} id="target" value={to} onChange={e => setTo(e.target.value)}>
              <option value="">Select target</option>
              {graph.statuses.map(s => <option key={s.id} value={s.id} disabled={s.id === from}>{s.name}</option>)}
            </select>
          </div>
          <button className={styles.btn} disabled={!from || !to || from === to}>Create Transition</button>
        </form>

        {editing && <form className={styles.section} onSubmit={event => {
          event.preventDefault();
          void submit(async () => {
            const saved = await saveRules(editing, allowed, author);
            setGraph({ ...graph, transitions: graph.transitions.map(rule => rule === editing ? saved : rule) });
            setEditing(null);
            return 'Transition rule saved.';
          });
        }}>
          <fieldset>
            <legend>Rule for {editing.from.name} → {editing.to.name}</legend>
            <label><input type="checkbox" checked={author} onChange={e => setAuthor(e.target.checked)} /> Issue author</label>
            {roles.map(role => <div key={role.id}><label>
              <input type="checkbox" checked={allowed.includes(role.id)} onChange={e =>
                setAllowed(e.target.checked ? [...allowed, role.id] : allowed.filter(id => id !== role.id))
              } /> {role.name}
            </label></div>)}
          </fieldset>
          <div className={styles.actions}>
            <button className={styles.btn} type="button" onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
            <button className={styles.primaryBtn}>Save Rule</button>
          </div>
        </form>}
      </fieldset>}
    </main>
  );
}
