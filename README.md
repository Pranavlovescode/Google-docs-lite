# Google Docs Lite - Real-Time Collaborative Document Editor

A production-grade real-time collaborative document editor built with React, TipTap, Yjs, Node.js, PostgreSQL, and Redis.

## Architecture Overview

### Backend
- **Node.js + TypeScript + Express** - REST API server
- **Socket.IO** - WebSocket server for real-time collaboration
- **Yjs** - CRDT-based conflict-free document synchronization
- **PostgreSQL** - Persistent storage for documents, users, versions, comments
- **Redis** - Pub/Sub for cross-instance WebSocket scaling + presence management

### Frontend
- **React + TypeScript** - UI framework
- **TipTap** - Rich text editor
- **Yjs** - Client-side CRDT document management
- **Socket.IO Client** - Real-time WebSocket client
- **Tailwind CSS** - Styling

## Features

✅ **Real-Time Editing**
- Simultaneous multi-user editing
- Character-level granularity
- Conflict-free synchronization using Yjs CRDTs

✅ **Cursor & Presence**
- Live cursors and text selections
- Stable colors per user
- Active collaborators list
- Join/leave events

✅ **Version History**
- Timestamped document snapshots
- Track author of changes
- Restore any previous version

✅ **Document Management**
- Create, rename, delete documents
- Folder/workspace support
- Auto-save
- Star/favorite documents

✅ **Access Control**
- Role-based permissions (owner/editor/commenter/viewer)
- Secure document sharing via links
- Permission enforcement on HTTP and WebSocket layers

✅ **Comments & Mentions**
- Inline comments on selected text
- Threaded replies
- @mentions with notifications
- Resolve/unresolve comments

✅ **Authentication & Security**
- JWT-based authentication
- OAuth support (Google/GitHub) - structure ready
- Secure WebSocket authentication
- Rate limiting & XSS sanitization

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis 6+

### Backend Setup

```bash
cd backend
npm install

# Copy environment variables
cp .env.example .env
# Edit .env with your database and Redis URLs

# Start development server
npm run dev
```

Backend runs on `http://localhost:8080`

### Frontend Setup

```bash
cd frontend
npm install

# Copy environment variables (optional)
# Create .env.local with:
# VITE_API_URL=http://localhost:3001
# VITE_WS_URL=http://localhost:3001

# Start development server
npm run dev
```

Frontend runs on `http://localhost:3000`

## Project Structure

### Backend

```
backend/
├── src/
│   ├── app.ts                 # Express app setup
│   ├── server.ts              # Server entry point
│   ├── config/                # Configuration (DB, Redis, logger)
│   ├── auth/                  # Authentication (JWT, OAuth)
│   ├── modules/
│   │   ├── collaboration/     # WebSocket gateway, Yjs manager, presence
│   │   ├── documents/         # Document CRUD, permissions, versions
│   │   └── comments/          # Comments and mentions
│   ├── middlewares/           # Error handling, rate limiting
│   └── utils/                 # Utilities
└── migrations/                # Database migrations
```

### Frontend

```
frontend/
├── src/
│   ├── components/
│   │   ├── Editor/            # TipTap + Yjs editor component
│   │   ├── DocumentView/      # Document view page
│   │   ├── DocumentList/      # Document list page
│   │   └── Login/             # Authentication page
│   ├── hooks/
│   │   └── useCollaboration.ts # Yjs + WebSocket collaboration hook
│   ├── store/                 # Zustand state management
│   ├── config/                # API and WebSocket config
│   └── utils/                 # Utilities
```

## Key Implementation Details

### CRDT Synchronization Flow

1. **Client edits** → TipTap updates local Y.Doc
2. **Yjs emits update** → Client sends binary update to server via WebSocket
3. **Server applies update** → Updates in-memory Y.Doc
4. **Server broadcasts** → Publishes to Redis Pub/Sub + local Socket.IO room
5. **Other instances/clients** → Receive update, apply to Y.Doc, UI updates automatically

### WebSocket Events

- `doc:join` - Join document room, receive initial sync
- `doc:update` - Yjs document update
- `doc:awareness` - Cursor/selection/presence update
- `doc:init` - Initial document state + collaborators
- `doc:user-joined` / `doc:user-left` - Presence events

### Database Schema

See `backend/migrations/001_initial_schema.sql` for complete schema.

Key tables:
- `users` - User accounts
- `documents` - Document metadata
- `document_snapshots` - Yjs state snapshots for versioning
- `document_roles` - Per-user per-document permissions
- `comment_threads` / `comments` - Commenting system
- `workspaces` / `workspace_members` - Workspace organization

### Redis Keys

- `doc:<docId>:updates` - Pub/Sub channel for Yjs updates
- `doc:<docId>:awareness` - Pub/Sub channel for presence/cursors
- `presence:doc:<docId>` - Hash of active users with presence data
- `lock:doc:<docId>:snapshot` - Distributed lock for snapshotting

## Production Considerations

- **Scaling**: Multiple Node instances behind load balancer, Redis Pub/Sub handles cross-instance sync
- **Persistence**: Yjs snapshots stored in PostgreSQL, updates optionally logged
- **Security**: JWT auth, XSS sanitization, rate limiting, permission checks
- **Reliability**: Reconnect logic, session recovery, graceful degradation

## Next Steps / TODO

- [ ] OAuth implementation (Google/GitHub)
- [ ] Workspace management UI
- [ ] Version history UI with diff view
- [ ] Comment system UI
- [ ] Offline editing with sync queue
- [ ] Export to PDF/Markdown
- [ ] AI document summary endpoint
- [ ] Activity & audit logs UI
- [ ] Folder management UI
- [ ] Share link generation UI

## License

MIT
