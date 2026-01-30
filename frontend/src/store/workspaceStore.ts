import { create } from 'zustand';
import { api } from '../config/api';

interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

interface WorkspaceMember {
  id: string;
  userId: string;
  role: string;
  user: User;
}

interface Workspace {
  id: string;
  name: string;
  ownerId: string;
  owner: User;
  members?: WorkspaceMember[];
  _count?: {
    documents: number;
    members: number;
  };
  createdAt: string;
  updatedAt: string;
}

interface WorkspaceState {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  members: WorkspaceMember[];
  hasWorkspace: boolean | null;
  isLoading: boolean;
  
  // Actions
  checkHasWorkspace: () => Promise<boolean>;
  fetchWorkspaces: () => Promise<void>;
  createWorkspace: (name: string) => Promise<Workspace>;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  updateWorkspace: (workspaceId: string, data: { name: string }) => Promise<void>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
  
  // Member actions
  fetchMembers: (workspaceId: string) => Promise<void>;
  addMember: (workspaceId: string, email: string, role?: string) => Promise<WorkspaceMember>;
  removeMember: (workspaceId: string, memberId: string) => Promise<void>;
  updateMemberRole: (workspaceId: string, memberId: string, role: string) => Promise<void>;
  
  // Utility
  clearWorkspace: () => void;
}

const CURRENT_WORKSPACE_KEY = 'current_workspace_id';

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  currentWorkspace: null,
  members: [],
  hasWorkspace: null,
  isLoading: false,

  checkHasWorkspace: async () => {
    try {
      const response = await api.get('/workspaces/check');
      const { hasWorkspace } = response.data;
      set({ hasWorkspace });
      return hasWorkspace;
    } catch (error) {
      console.error('Failed to check workspace status:', error);
      set({ hasWorkspace: false });
      return false;
    }
  },

  fetchWorkspaces: async () => {
    set({ isLoading: true });
    try {
      const response = await api.get('/workspaces');
      const workspaces = response.data;
      set({ workspaces, hasWorkspace: workspaces.length > 0 });
      
      // Auto-select workspace if none selected
      if (workspaces.length > 0 && !get().currentWorkspace) {
        const savedWorkspaceId = localStorage.getItem(CURRENT_WORKSPACE_KEY);
        const workspaceToSelect = savedWorkspaceId 
          ? workspaces.find((w: Workspace) => w.id === savedWorkspaceId) || workspaces[0]
          : workspaces[0];
        
        if (workspaceToSelect) {
          await get().selectWorkspace(workspaceToSelect.id);
        }
      }
    } catch (error) {
      console.error('Failed to fetch workspaces:', error);
    } finally {
      set({ isLoading: false });
    }
  },

  createWorkspace: async (name: string) => {
    const response = await api.post('/workspaces', { name });
    const workspace = response.data;
    set((state) => ({ 
      workspaces: [...state.workspaces, workspace],
      hasWorkspace: true,
    }));
    return workspace;
  },

  selectWorkspace: async (workspaceId: string) => {
    try {
      const response = await api.get(`/workspaces/${workspaceId}`);
      const workspace = response.data;
      localStorage.setItem(CURRENT_WORKSPACE_KEY, workspaceId);
      set({ currentWorkspace: workspace, members: workspace.members || [] });
    } catch (error) {
      console.error('Failed to select workspace:', error);
      throw error;
    }
  },

  updateWorkspace: async (workspaceId: string, data: { name: string }) => {
    const response = await api.patch(`/workspaces/${workspaceId}`, data);
    const updated = response.data;
    set((state) => ({
      workspaces: state.workspaces.map((w) => (w.id === workspaceId ? { ...w, ...updated } : w)),
      currentWorkspace: state.currentWorkspace?.id === workspaceId 
        ? { ...state.currentWorkspace, ...updated } 
        : state.currentWorkspace,
    }));
  },

  deleteWorkspace: async (workspaceId: string) => {
    await api.delete(`/workspaces/${workspaceId}`);
    set((state) => {
      const workspaces = state.workspaces.filter((w) => w.id !== workspaceId);
      const currentWorkspace = state.currentWorkspace?.id === workspaceId 
        ? workspaces[0] || null 
        : state.currentWorkspace;
      
      if (currentWorkspace) {
        localStorage.setItem(CURRENT_WORKSPACE_KEY, currentWorkspace.id);
      } else {
        localStorage.removeItem(CURRENT_WORKSPACE_KEY);
      }
      
      return { 
        workspaces, 
        currentWorkspace,
        hasWorkspace: workspaces.length > 0,
      };
    });
  },

  fetchMembers: async (workspaceId: string) => {
    const response = await api.get(`/workspaces/${workspaceId}/members`);
    set({ members: response.data });
  },

  addMember: async (workspaceId: string, email: string, role?: string) => {
    const response = await api.post(`/workspaces/${workspaceId}/members`, { email, role });
    const member = response.data;
    set((state) => ({ members: [...state.members, member] }));
    return member;
  },

  removeMember: async (workspaceId: string, memberId: string) => {
    await api.delete(`/workspaces/${workspaceId}/members/${memberId}`);
    set((state) => ({ members: state.members.filter((m) => m.userId !== memberId) }));
  },

  updateMemberRole: async (workspaceId: string, memberId: string, role: string) => {
    const response = await api.patch(`/workspaces/${workspaceId}/members/${memberId}`, { role });
    const updated = response.data;
    set((state) => ({
      members: state.members.map((m) => (m.userId === memberId ? updated : m)),
    }));
  },

  clearWorkspace: () => {
    localStorage.removeItem(CURRENT_WORKSPACE_KEY);
    set({ workspaces: [], currentWorkspace: null, members: [], hasWorkspace: null });
  },
}));
