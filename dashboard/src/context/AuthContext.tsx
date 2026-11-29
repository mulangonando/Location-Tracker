import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import api from '../api';

interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

interface AuthContextType {
  user: AdminUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('salestrack_admin_token');
    if (!token) { setIsLoading(false); return; }
    api.get<AdminUser>('/auth/me')
      .then(({ data }) => setUser(data))
      .catch(() => localStorage.removeItem('salestrack_admin_token'))
      .finally(() => setIsLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const { data } = await api.post<{ access_token: string }>('/auth/login', { email, password });
    localStorage.setItem('salestrack_admin_token', data.access_token);
    const me = await api.get<AdminUser>('/auth/me');
    setUser(me.data);
  }

  function logout() {
    localStorage.removeItem('salestrack_admin_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
