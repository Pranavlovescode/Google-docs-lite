# Frontend - Google Docs Lite

React + TypeScript frontend for real-time collaborative document editor using TipTap and Yjs.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables** (optional)
   ```bash
   # Create .env.local
   VITE_API_URL=http://localhost:3001
   VITE_WS_URL=http://localhost:3001
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

Frontend will run on `http://localhost:3000`

## Project Structure

```
src/
├── components/
│   ├── Editor/           # TipTap + Yjs editor component
│   ├── DocumentView/     # Document view page
│   ├── DocumentList/     # Document list page
│   └── Login/            # Authentication page
├── hooks/
│   └── useCollaboration.ts # Yjs + WebSocket collaboration hook
├── store/
│   └── authStore.ts      # Zustand auth state
├── config/
│   ├── api.ts            # Axios API client
│   └── websocket.ts      # Socket.IO client
├── utils/
│   └── yjs.ts            # Yjs utilities
└── App.tsx               # Main app component
```

## Key Components

### Editor Component
- Uses TipTap rich text editor
- Integrates Yjs for CRDT synchronization
- Handles real-time cursor/selection updates
- Shows active collaborators

### useCollaboration Hook
- Manages Yjs document lifecycle
- Handles WebSocket connection
- Syncs document updates
- Manages presence/awareness

## Features

- ✅ Real-time collaborative editing
- ✅ Live cursors and selections
- ✅ Active collaborators list
- ✅ Rich text formatting (bold, italic, headings)
- ✅ Auto-save (via Yjs updates)
- ✅ Connection status indicator

## Development

### Adding New TipTap Extensions

```typescript
import { Extension } from '@tiptap/core';

const editor = useEditor({
  extensions: [
    StarterKit,
    Collaboration.configure({ document: yDoc }),
    YourCustomExtension,
  ],
});
```

### Customizing Editor Styles

Edit `Editor.tsx` and modify the `editorProps.attributes.class` or add custom CSS.

## Production Build

```bash
npm run build
```

Output will be in `dist/` directory.

## Environment Variables

- `VITE_API_URL` - Backend API URL (default: `http://localhost:3001`)
- `VITE_WS_URL` - WebSocket server URL (default: `http://localhost:3001`)
