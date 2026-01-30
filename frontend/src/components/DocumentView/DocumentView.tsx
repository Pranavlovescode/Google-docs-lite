import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Editor } from '../Editor/Editor';
import { api } from '../../config/api';
import { useAuthStore } from '../../store/authStore';

interface Document {
  id: string;
  title: string;
  workspace_id: string;
  role: 'owner' | 'editor' | 'commenter' | 'viewer';
}

export function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;

    api
      .get(`/documents/${id}`)
      .then((response) => {
        setDocument(response.data);
        setLoading(false);
      })
      .catch((error) => {
        console.error('Failed to load document:', error);
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return <div className="p-8">Loading document...</div>;
  }

  if (!document || !user) {
    return <div className="p-8">Document not found</div>;
  }

  // Generate stable color for user
  const getUserColor = (userId: string): string => {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
      '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52BE80',
    ];
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="h-screen flex flex-col">
      {/* Document header */}
      <div className="border-b p-4 bg-white">
        <h1 className="text-2xl font-semibold">{document.title}</h1>
        <p className="text-sm text-gray-500">Role: {document.role}</p>
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-auto">
        <Editor
          docId={id!}
          userId={user.id}
          userName={user.name}
          userColor={getUserColor(user.id)}
        />
      </div>
    </div>
  );
}
