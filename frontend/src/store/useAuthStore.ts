import { create } from 'zustand';
import { api, ApiError, AuthResponseDTO, UserDTO } from '../lib/api';

const LEGACY_TOKEN_STORAGE_KEY = 'finflow_token';
const USER_STORAGE_KEY = 'finflow_user';

function purgeLegacyToken(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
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

function writeStoredUser(user: UserDTO): void {
  if (typeof localStorage === 'undefined') return;
  purgeLegacyToken();
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function clearStoredAuth(): void {
  if (typeof localStorage === 'undefined') return;
  purgeLegacyToken();
  localStorage.removeItem(USER_STORAGE_KEY);
}

export interface AuthState {
  user: UserDTO | null;
  isAuthenticated: boolean;
  isAuthChecking: boolean;

  setAuth: (authResponse: AuthResponseDTO) => void;
  setUser: (user: UserDTO) => void;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  clearUnauthorized: () => void;
}

purgeLegacyToken();
const initialUser = readStoredUser();

export const useAuthStore = create<AuthState>((set) => ({
  user: initialUser,
  isAuthenticated: Boolean(initialUser),
  isAuthChecking: true,

  setAuth: (authResponse: AuthResponseDTO) => {
    writeStoredUser(authResponse.user);
    set({
      user: authResponse.user,
      isAuthenticated: true,
      isAuthChecking: false,
    });
  },

  setUser: (user: UserDTO) => {
    writeStoredUser(user);
    set({ user });
  },

  logout: async () => {
    try {
      await api.auth.logout();
    } catch {
      // Always clear local UI session even when offline or server revoke fails.
    } finally {
      clearStoredAuth();
      set({
        user: null,
        isAuthenticated: false,
        isAuthChecking: false,
      });
    }
  },

  clearUnauthorized: () => {
    clearStoredAuth();
    set({
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });
  },

  checkAuth: async () => {
    purgeLegacyToken();
    const storedUser = readStoredUser();
    set({
      user: storedUser,
      isAuthenticated: Boolean(storedUser),
      isAuthChecking: true,
    });

    try {
      const me = await api.auth.me();
      writeStoredUser(me);
      set({
        user: me,
        isAuthenticated: true,
        isAuthChecking: false,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        try {
          const refreshed = await api.auth.refresh();
          writeStoredUser(refreshed.user);
          set({
            user: refreshed.user,
            isAuthenticated: true,
            isAuthChecking: false,
          });
          return;
        } catch (refreshErr) {
          if (
            refreshErr instanceof ApiError &&
            (refreshErr.status === 401 || refreshErr.status === 403)
          ) {
            clearStoredAuth();
            set({
              user: null,
              isAuthenticated: false,
              isAuthChecking: false,
            });
            return;
          }
          // Preserve UI hint on offline/5xx during refresh
          set({
            user: storedUser,
            isAuthenticated: Boolean(storedUser),
            isAuthChecking: false,
          });
          return;
        }
      }
      // Strictly clear persisted UI hint only on 401; preserve when offline or on 5xx
      set({
        user: storedUser,
        isAuthenticated: Boolean(storedUser),
        isAuthChecking: false,
      });
    }
  },
}));
