import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { PermissionGuard } from './components/PermissionGuard';
import { AuthProvider } from './context/AuthContext';
import { BoardPage } from './pages/BoardPage';
import { CreateIssuePage } from './pages/CreateIssuePage';
import { EditIssuePage } from './pages/EditIssuePage';
import { FillAttributesPage } from './pages/FillAttributesPage';
import { LifecyclePage } from './pages/LifecyclePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { RolesPage } from './pages/RolesPage';
import { SprintsPage } from './pages/SprintsPage';
import { ViewIssuePage } from './pages/ViewIssuePage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Navbar />
        <Routes>
          <Route path="/" element={<BoardPage />} />
          <Route path="/board" element={<BoardPage />} />
          <Route path="/sprints" element={<SprintsPage />} />
          <Route path="/lifecycle" element={<LifecyclePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/roles"
            element={
              <PermissionGuard permission="MANAGE_ROLES">
                <RolesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/issues/new"
            element={
              <PermissionGuard permission="CREATE_ISSUE">
                <CreateIssuePage />
              </PermissionGuard>
            }
          />
          <Route
            path="/issues/:id"
            element={
              <PermissionGuard permission="VIEW_ISSUE">
                <ViewIssuePage />
              </PermissionGuard>
            }
          />
          <Route
            path="/issues/:id/attributes"
            element={
              <PermissionGuard permission="EDIT_ISSUE">
                <FillAttributesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/issues/:id/edit"
            element={
              <PermissionGuard permission="EDIT_ISSUE">
                <EditIssuePage />
              </PermissionGuard>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
