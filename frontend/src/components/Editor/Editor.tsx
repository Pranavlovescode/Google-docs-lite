import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import { useCollaboration } from '../../hooks/useCollaboration';
import { useEffect, useMemo } from 'react';

interface EditorProps {
  docId: string;
  userId: string;
  userName: string;
  userColor: string;
}

/**
 * Rich text editor component using TipTap + Yjs for real-time collaboration
 */
export function Editor({ docId, userId, userName, userColor }: EditorProps) {
  const { doc, awareness, collaborators, isConnected, setUser } = useCollaboration(docId);

  // Set user info when awareness is ready
  useEffect(() => {
    if (awareness) {
      setUser({ name: userName, color: userColor });
    }
  }, [awareness, setUser, userName, userColor]);

  // Build extensions only when doc and awareness are ready
  const extensions = useMemo(() => {
    const baseExtensions = [
      StarterKit.configure({
        history: false, // Disable history since Yjs handles this
      }),
    ];

    if (doc) {
      baseExtensions.push(
        Collaboration.configure({
          document: doc,
        }) as any
      );
    }

    if (doc && awareness) {
      baseExtensions.push(
        CollaborationCursor.configure({
          provider: { awareness },
          user: {
            name: userName,
            color: userColor,
          },
        }) as any
      );
    }

    return baseExtensions;
  }, [doc, awareness, userName, userColor]);

  const editor = useEditor(
    {
      extensions,
      editorProps: {
        attributes: {
          class: 'prose prose-lg max-w-none focus:outline-none min-h-[500px] p-8',
        },
      },
    },
    [doc, awareness]
  );

  // Loading state - waiting for document
  if (!doc) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Connecting to document...</p>
        </div>
      </div>
    );
  }

  // Loading state - waiting for editor
  if (!editor) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading editor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col">
      {/* Connection status and collaborators */}
      <div className="px-8 py-2 bg-gray-100 border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}
          />
          <span className="text-sm text-gray-600">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        {/* Show collaborators */}
        <div className="flex items-center gap-2">
          {/* Current user */}
          <div
            className="flex items-center gap-1 px-2 py-1 bg-white rounded border"
            style={{ borderColor: userColor }}
          >
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: userColor }}
            />
            <span className="text-sm font-medium">{userName} (you)</span>
          </div>
          {/* Other collaborators */}
          {collaborators.map((collab) => (
            <div
              key={collab.clientId}
              className="flex items-center gap-1 px-2 py-1 bg-white rounded border"
              style={{ borderColor: collab.color }}
            >
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: collab.color }}
              />
              <span className="text-sm">{collab.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Editor toolbar */}
      <div className="border-b p-2 flex gap-2 bg-white">
        <button
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`px-3 py-1 rounded ${editor.isActive('bold') ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          Bold
        </button>
        <button
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`px-3 py-1 rounded ${editor.isActive('italic') ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          Italic
        </button>
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className={`px-3 py-1 rounded ${editor.isActive('heading', { level: 1 }) ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          H1
        </button>
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className={`px-3 py-1 rounded ${editor.isActive('heading', { level: 2 }) ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          H2
        </button>
        <button
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={`px-3 py-1 rounded ${editor.isActive('bulletList') ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          • List
        </button>
        <button
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={`px-3 py-1 rounded ${editor.isActive('orderedList') ? 'bg-blue-500 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
        >
          1. List
        </button>
      </div>

      {/* Editor content */}
      <div className="flex-1 overflow-auto bg-white">
        <EditorContent editor={editor} />
      </div>

      {/* Cursor styles for collaboration */}
      <style>{`
        /* Remote user cursor caret */
        .collaboration-cursor__caret {
          border-left: 1px solid #0d0d0d;
          border-right: 1px solid #0d0d0d;
          margin-left: -1px;
          margin-right: -1px;
          pointer-events: none;
          position: relative;
          word-break: normal;
        }
        
        /* Remote user cursor label */
        .collaboration-cursor__label {
          border-radius: 3px 3px 3px 0;
          color: #fff;
          font-size: 12px;
          font-style: normal;
          font-weight: 600;
          left: -1px;
          line-height: normal;
          padding: 0.1rem 0.3rem;
          position: absolute;
          top: -1.4em;
          user-select: none;
          white-space: nowrap;
        }

        /* Selection highlight for remote users */
        .ProseMirror .selection {
          background: rgba(0, 0, 0, 0.1);
        }

        /* Make sure the editor fills the space */
        .ProseMirror {
          min-height: 100%;
        }

        /* Focus styles */
        .ProseMirror:focus {
          outline: none;
        }
      `}</style>
    </div>
  );
}
