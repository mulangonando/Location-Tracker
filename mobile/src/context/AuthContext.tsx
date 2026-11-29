import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import api, { setAuthToken } from '@/lib/api';
import { TOKEN_KEY, USER_KEY } from '@/lib/constants';
import type { User, AuthTokens } from '@/lib/types';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
}

type AuthAction =
  | { type: 'SET_USER'; user: User; token: string }
  | { type: 'CLEAR' }
  | { type: 'SET_LOADING'; loading: boolean };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_USER':
      return { user: action.user, token: action.token, isLoading: false };
    case 'CLEAR':
      return { user: null, token: null, isLoading: false };
    case 'SET_LOADING':
      return { ...state, isLoading: action.loading };
    default:
      return state;
  }
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, {
    user: null,
    token: null,
    isLoading: true,
  });

  // Restore session on mount
  useEffect(() => {
    (async () => {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          setAuthToken(token);
          const { data: user } = await api.get<User>('/auth/me');
          dispatch({ type: 'SET_USER', user, token });
          router.replace('/(app)');
        } else {
          dispatch({ type: 'CLEAR' });
          router.replace('/(auth)/login');
        }
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        dispatch({ type: 'CLEAR' });
        router.replace('/(auth)/login');
      }
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    // Note: we intentionally do NOT set the global isLoading flag here.
    // The login screen's own `submitting` state drives the button spinner, and
    // if this call throws (e.g. wrong password), the form must stay visible.
    const { data } = await api.post<AuthTokens>('/auth/login', { email, password });
    await SecureStore.setItemAsync(TOKEN_KEY, data.access_token);
    setAuthToken(data.access_token);
    const { data: user } = await api.get<User>('/auth/me');
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    dispatch({ type: 'SET_USER', user, token: data.access_token });
    router.replace('/(app)');
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // best-effort
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    setAuthToken(null);
    dispatch({ type: 'CLEAR' });
    router.replace('/(auth)/login');
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
