import { useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom';
import { CreateIssuePage } from './pages/CreateIssuePage';
import { EditIssuePage } from './pages/EditIssuePage';
import { FillAttributesPage } from './pages/FillAttributesPage';
import { LifecyclePage } from './pages/LifecyclePage';
import { ViewIssuePage } from './pages/ViewIssuePage';

function HomeStub() {
  const [issueId, setIssueId] = useState('ISS-1');
  const navigate = useNavigate();

  return (
    <div style={{ maxWidth: 640, margin: '32px auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1>IssueTrack — Issue Management (IM-1 .. IM-5)</h1>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
        <Link to="/lifecycle">Lifecycle Settings</Link>
        <Link to="/issues/new">+ Create Issue</Link>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (issueId.trim()) navigate(`/issues/${issueId.trim()}`);
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <input
          value={issueId}
          onChange={(e) => setIssueId(e.target.value)}
          placeholder="ISS-1"
          aria-label="Issue ID"
        />
        <button type="submit">Open Issue</button>
      </form>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeStub />} />
        <Route path="/lifecycle" element={<LifecyclePage />} />
        <Route path="/issues/new" element={<CreateIssuePage />} />
        <Route path="/issues/:id" element={<ViewIssuePage />} />
        <Route path="/issues/:id/attributes" element={<FillAttributesPage />} />
        <Route path="/issues/:id/edit" element={<EditIssuePage />} />
      </Routes>
    </BrowserRouter>
  );
}