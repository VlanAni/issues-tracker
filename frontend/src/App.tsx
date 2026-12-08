import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BoardPage } from './pages/BoardPage';
import { CreateIssuePage } from './pages/CreateIssuePage';
import { EditIssuePage } from './pages/EditIssuePage';
import { FillAttributesPage } from './pages/FillAttributesPage';
import { LifecyclePage } from './pages/LifecyclePage';
import { SprintsPage } from './pages/SprintsPage';
import { ViewIssuePage } from './pages/ViewIssuePage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<BoardPage />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/sprints" element={<SprintsPage />} />
        <Route path="/lifecycle" element={<LifecyclePage />} />
        <Route path="/issues/new" element={<CreateIssuePage />} />
        <Route path="/issues/:id" element={<ViewIssuePage />} />
        <Route path="/issues/:id/attributes" element={<FillAttributesPage />} />
        <Route path="/issues/:id/edit" element={<EditIssuePage />} />
      </Routes>
    </BrowserRouter>
  );
}