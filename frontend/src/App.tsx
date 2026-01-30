import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { useWorkspaceStore } from './store/workspaceStore';
import { Login } from './components/Login/Login';
import { DocumentList } from './components/DocumentList/DocumentList';
import { DocumentView } from './components/DocumentView/DocumentView';
import { WorkspaceSetup } from './components/WorkspaceSetup/WorkspaceSetup';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { token, isLoading, checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  if (isLoading) {
    return <div className="p-8">Loading...</div>;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function WorkspaceRequired({ children }: { children: React.ReactNode }) {
  const { token } = useAuthStore();
  const { hasWorkspace, checkHasWorkspace, clearWorkspace } = useWorkspaceStore();
  const [isChecking, setIsChecking] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      clearWorkspace();
      return;
    }

    const check = async () => {
      setIsChecking(true);
      const has = await checkHasWorkspace();
      setIsChecking(false);
      
      if (!has) {
        navigate('/workspace/setup', { replace: true });
      }
    };

    check();
  }, [token, checkHasWorkspace, navigate, clearWorkspace]);

  if (isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (hasWorkspace === false) {
    return <Navigate to="/workspace/setup" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/workspace/setup"
          element={
            <ProtectedRoute>
              <WorkspaceSetup />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workspace/new"
          element={
            <ProtectedRoute>
              <WorkspaceSetup />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents"
          element={
            <ProtectedRoute>
              <WorkspaceRequired>
                <DocumentList />
              </WorkspaceRequired>
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents/:id"
          element={
            <ProtectedRoute>
              <WorkspaceRequired>
                <DocumentView />
              </WorkspaceRequired>
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/documents" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
