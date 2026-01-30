import { create } from 'zustand';
import { api } from '../config/api';
import { reconnectSocket, disconnectSocket } from '../config/websocket';

interface User {
  id: string;
  email: string;
  name: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: true,

  login: async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    const { user, token } = response.data;
    localStorage.setItem('auth_token', token);
    set({ user, token });
    // Reconnect WebSocket with new token
    reconnectSocket();
  },

  register: async (email: string, password: string, name: string) => {
    const response = await api.post('/auth/register', { email, password, name });
    const { user, token } = response.data;
    localStorage.setItem('auth_token', token);
    set({ user, token });
    // Reconnect WebSocket with new token
    reconnectSocket();
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_workspace_id');
    // Disconnect WebSocket
    disconnectSocket();
    set({ user: null, token: null });
  },

  checkAuth: async () => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      set({ isLoading: false });
      return;
    }

    try {
      // Decode JWT to get user info (basic decode - not verification)
      const payload = JSON.parse(atob(token.split('.')[1]));
      set({ 
        token, 
        user: { id: payload.userId, email: payload.email, name: payload.email.split('@')[0] },
        isLoading: false 
      });
      // Initialize WebSocket connection
      reconnectSocket();
    } catch (error) {
      localStorage.removeItem('auth_token');
      set({ user: null, token: null, isLoading: false });
    }
  },
}));
