import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from '../api/client';
import type { Role, User } from '../api/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  demoLogin: (role: Role) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('evalai:unauthorized', onUnauthorized);
    return () => window.removeEventListener('evalai:unauthorized', onUnauthorized);
  }, []);

  const finish = (res: { token: string; user: User }) => {
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  };

  const login = useCallback(
    async (email: string, password: string) => finish(await api<{ token: string; user: User }>('/auth/login', { body: { email, password } })),
    [],
  );
  const demoLogin = useCallback(
    async (role: Role) => finish(await api<{ token: string; user: User }>('/auth/demo', { body: { role } })),
    [],
  );
  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, login, demoLogin, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function homePath(role: Role): string {
  return role === 'student' ? '/student/assignments' : role === 'faculty' ? '/faculty/dashboard' : '/head/dashboard';
}
