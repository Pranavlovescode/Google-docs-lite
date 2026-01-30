# Backend - Google Docs Lite

Real-time collaborative document editor backend built with Node.js, TypeScript, Express, Socket.IO, Yjs, PostgreSQL, and Redis.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your database and Redis URLs
   ```

3. **Set up PostgreSQL database**
   ```bash
   createdb docs_db
   psql -U postgres -d docs_db < migrations/001_initial_schema.sql
   ```

4. **Start Redis** (if not running)
   ```bash
   redis-server
   ```

5. **Run migrations** (if using node-pg-migrate)
   ```bash
   npm run migrate:up
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

Server will run on `http://localhost:8000`

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Documents
- `GET /api/documents` - List documents (query: `workspaceId`, `folderId`)
- `POST /api/documents` - Create document
- `GET /api/documents/:id` - Get document
- `PATCH /api/documents/:id` - Update document
- `DELETE /api/documents/:id` - Delete document (soft delete)
- `POST /api/documents/:id/star` - Star document
- `DELETE /api/documents/:id/star` - Unstar document

### Versions
- `GET /api/documents/:id/versions` - List document versions
- `POST /api/documents/:id/versions/:versionNumber/restore` - Restore version

### Comments
- `GET /api/documents/:documentId/comments` - List comment threads
- `POST /api/comments/threads` - Create comment thread
- `POST /api/comments` - Add comment to thread
- `POST /api/comments/threads/:threadId/resolve` - Resolve thread
- `POST /api/comments/threads/:threadId/unresolve` - Unresolve thread

## WebSocket Events

### Client → Server
- `doc:join` - Join document room
  ```json
  {
    "docId": "uuid",
    "clientId": "socket-id",
    "stateVectorBase64": "base64-string (optional)"
  }
  ```
- `doc:update` - Send Yjs document update
  ```json
  {
    "docId": "uuid",
    "updateBase64": "base64-encoded-yjs-update",
    "clientId": "socket-id"
  }
  ```
- `doc:awareness` - Send cursor/selection update
  ```json
  {
    "docId": "uuid",
    "awarenessUpdate": {
      "cursor": {
        "position": 0,
        "selection": { "start": 0, "end": 10 }
      }
    }
  }
  ```

### Server → Client
- `doc:init` - Initial document sync
- `doc:update` - Document update from another client
- `doc:awareness` - Cursor/selection update from another client
- `doc:user-joined` - User joined document
- `doc:user-left` - User left document
- `error` - Error event

## Architecture

### Real-Time Sync Flow

1. Client connects via Socket.IO with JWT token
2. Client sends `doc:join` with document ID
3. Server checks permissions, loads/creates Y.Doc
4. Server sends `doc:init` with current document state
5. Client applies update to local Y.Doc
6. On edit, client Yjs emits update → sent to server via `doc:update`
7. Server applies update to server Y.Doc
8. Server broadcasts to:
   - Local Socket.IO room (other clients on same instance)
   - Redis Pub/Sub channel (other Node instances)
9. Other instances/clients receive update and apply to their Y.Doc

### Yjs Document Management

- **In-memory cache**: Active documents stored in `YDocManager`
- **Snapshots**: Periodic snapshots stored in PostgreSQL
- **TTL**: Documents evicted after 30 minutes of inactivity
- **Lazy loading**: Documents loaded from snapshot on first access

### Redis Usage

- **Pub/Sub channels**:
  - `doc:<docId>:updates` - Yjs document updates
  - `doc:<docId>:awareness` - Presence/cursor updates
- **Data structures**:
  - `presence:doc:<docId>` - Hash of active users
  - `lock:doc:<docId>:snapshot` - Distributed locks

## Development

### Project Structure

```
src/
├── app.ts                 # Express app setup
├── server.ts              # Server entry point
├── config/                # Configuration
│   ├── env.ts            # Environment variables
│   ├── db.ts             # PostgreSQL connection
│   ├── redis.ts          # Redis clients
│   └── logger.ts         # Winston logger
├── auth/                  # Authentication
│   ├── jwtMiddleware.ts  # JWT verification
│   ├── authService.ts    # Auth business logic
│   └── authController.ts # Auth routes
├── modules/
│   ├── collaboration/    # Real-time collaboration
│   │   ├── wsGateway.ts  # Socket.IO gateway
│   │   ├── yDocManager.ts # Yjs document manager
│   │   └── presenceService.ts # Presence management
│   ├── documents/        # Document management
│   │   ├── documentService.ts
│   │   ├── documentController.ts
│   │   ├── permissionService.ts
│   │   └── versionService.ts
│   └── comments/         # Comments system
│       ├── commentService.ts
│       └── commentController.ts
├── middlewares/          # Express middlewares
│   ├── errorHandler.ts
│   └── rateLimiter.ts
└── utils/                # Utilities
    ├── httpErrors.ts
    └── binary.ts
```

## Production Considerations

- Use environment variables for all secrets
- Set up proper CORS origins
- Enable rate limiting
- Use connection pooling for PostgreSQL
- Set up Redis cluster for high availability
- Enable HTTPS/WSS
- Set up monitoring and logging
- Use process manager (PM2) for Node.js
- Set up database backups
