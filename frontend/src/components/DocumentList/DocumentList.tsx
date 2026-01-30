import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../config/api';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useAuthStore } from '../../store/authStore';
import { WorkspaceSelector } from '../WorkspaceSelector/WorkspaceSelector';
import { MembersModal } from '../MembersModal/MembersModal';
import {
  joinWorkspaceRoom,
  leaveWorkspaceRoom,
  onDocumentCreated,
  onDocumentUpdated,
  onDocumentDeleted,
} from '../../config/websocket';

interface Document {
  id: string;
  title: string;
  updatedAt: string;
  is_starred: boolean;
}

export function DocumentList() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const navigate = useNavigate();
  
  const { currentWorkspace, fetchWorkspaces, isLoading: workspaceLoading } = useWorkspaceStore();
  const { logout, user } = useAuthStore();

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  // Fetch documents when workspace changes
  const fetchDocuments = useCallback(async () => {
    if (!currentWorkspace) return;

    setLoading(true);
    try {
      const response = await api.get('/documents', { params: { workspaceId: currentWorkspace.id } });
      setDocuments(response.data);
    } catch (error) {
      console.error('Failed to load documents:', error);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Subscribe to real-time workspace events
  useEffect(() => {
    if (!currentWorkspace) return;

    // Join workspace room for real-time updates
    joinWorkspaceRoom(currentWorkspace.id);

    // Handle document created event
    const unsubCreate = onDocumentCreated((data) => {
      console.log('Document created event received:', data);
      if (data.document) {
        setDocuments((prev) => {
          // Check if document already exists
          if (prev.some((doc) => doc.id === data.document.id)) {
            return prev;
          }
          return [data.document, ...prev];
        });
      }
    });

    // Handle document updated event
    const unsubUpdate = onDocumentUpdated((data) => {
      console.log('Document updated event received:', data);
      if (data.document) {
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === data.document.id
              ? { ...doc, ...data.document }
              : doc
          )
        );
      }
    });

    // Handle document deleted event
    const unsubDelete = onDocumentDeleted((data) => {
      console.log('Document deleted event received:', data);
      if (data.documentId) {
        setDocuments((prev) => prev.filter((doc) => doc.id !== data.documentId));
      }
    });

    // Cleanup
    return () => {
      leaveWorkspaceRoom(currentWorkspace.id);
      unsubCreate();
      unsubUpdate();
      unsubDelete();
    };
  }, [currentWorkspace]);

  const handleCreate = async () => {
    if (!currentWorkspace) return;
    
    try {
      const response = await api.post('/documents', {
        title: 'Untitled Document',
        workspaceId: currentWorkspace.id,
      });
      navigate(`/documents/${response.data.id}`);
    } catch (error) {
      console.error('Failed to create document:', error);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (workspaceLoading || loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="p-8">
          <div className="animate-pulse">
            <div className="h-8 w-48 bg-gray-200 rounded mb-6"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 bg-gray-200 rounded-lg"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">Docs</h1>
              <WorkspaceSelector onManageMembers={() => setShowMembersModal(true)} />
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.email}</span>
              <button
                onClick={handleLogout}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Documents</h2>
          <button
            onClick={handleCreate}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            New Document
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              onClick={() => navigate(`/documents/${doc.id}`)}
              className="bg-white p-4 border border-gray-200 rounded-lg hover:shadow-lg cursor-pointer transition-shadow"
            >
              <h3 className="font-semibold mb-2 text-gray-900">{doc.title}</h3>
              <p className="text-sm text-gray-500">
                Updated {new Date(doc.updatedAt).toLocaleDateString()}
              </p>
            </div>
          ))}
          {documents.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-12 bg-white rounded-lg border border-gray-200">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <p className="mt-4 text-lg font-medium">No documents yet</p>
              <p className="mt-2">Create your first document to get started!</p>
            </div>
          )}
        </div>
      </main>

      {/* Members Modal */}
      <MembersModal 
        isOpen={showMembersModal} 
        onClose={() => setShowMembersModal(false)} 
      />
    </div>
  );
}
