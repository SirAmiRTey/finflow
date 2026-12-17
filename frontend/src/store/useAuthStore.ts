import { create } from 'zustand';
import { api, ApiError, AuthResponseDTO, UserDTO } from '../lib/api';

const TOKEN_STORAGE_KEY = 'finflow_token';
const USER_STORAGE_KEY = 'finflow_user';

function readStoredToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

function readStoredUser(): UserDTO | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserDTO;
  } catch {
    return null;
  }
}

function writeStoredAuth(token: string, user: UserDTO): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function clearStoredAuth(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export interface AuthState {
  token: string | null;
  user: UserDTO | null;
  isAuthenticated: boolean;
  isAuthChecking: boolean;

  setAuth: (authResponse: AuthResponseDTO) => void;
  logout: () => void;
  checkAuth: () => Promise<void>;
  clearUnauthorized: () => void;
}

const initialToken = readStoredToken();
const initialUser = initialToken ? readStoredUser() : null;

export const useAuthStore = create<AuthState>((set) => ({
  token: initialToken,
  user: initialUser,
  isAuthenticated: Boolean(initialToken),
  isAuthChecking: Boolean(initialToken),

  setAuth: (authResponse: AuthResponseDTO) => {
    writeStoredAuth(authResponse.access_token, authResponse.user);
    set({
      token: authResponse.access_token,
      user: authResponse.user,
      isAuthenticated: true,
      isAuthChecking: false,
    });
  },

  logout: () => {
    clearStoredAuth();
    set({
      token: null,
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });
  },

  clearUnauthorized: () => {
    clearStoredAuth();
    set({
      token: null,
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });
  },

  checkAuth: async () => {
    const storedToken = readStoredToken();
    if (!storedToken) {
      clearStoredAuth();
      set({
        token: null,
        user: null,
        isAuthenticated: false,
        isAuthChecking: false,
      });
      return;
    }

    const storedUser = readStoredUser();
    set({
      token: storedToken,
      user: storedUser,
      isAuthenticated: true,
      isAuthChecking: true,
    });

    try {
      const me = await api.auth.me();
      writeStoredAuth(storedToken, me);
      set({
        token: storedToken,
        user: me,
        isAuthenticated: true,
        isAuthChecking: false,
      });
    } catch (err) {
      // Strictly clear persisted auth only on 401 Unauthorized; preserve token when offline or on 5xx
      if (err instanceof ApiError && err.status === 401) {
        clearStoredAuth();
        set({
          token: null,
          user: null,
          isAuthenticated: false,
          isAuthChecking: false,
        });
      } else {
        set({
          token: storedToken,
          user: storedUser,
          isAuthenticated: true,
          isAuthChecking: false,
        });
      }
    }
  },
}));
