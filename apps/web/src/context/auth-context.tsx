import type { RegisterClientRequest, User } from '@sgit/contracts';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string, website?: string) => Promise<void>;
  register: (input: RegisterClientRequest) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const onExpired = () => {
      localStorage.removeItem('sgit_access_token');
      setUser(null);
    };
    window.addEventListener('sgit:auth-expired', onExpired);
    return () => window.removeEventListener('sgit:auth-expired', onExpired);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('sgit_access_token');
    if (!token) {
      setIsLoading(false);
      return;
    }
    apiClient
      .me()
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem('sgit_access_token');
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (email: string, password: string, website?: string) => {
    const res = await apiClient.login({
      email,
      password,
      ...(website ? { website } : {}),
    });
    localStorage.setItem('sgit_access_token', res.accessToken);
    setUser(res.user);
  };

  const register = async (input: RegisterClientRequest) => {
    const res = await apiClient.register(input);
    localStorage.setItem('sgit_access_token', res.accessToken);
    setUser(res.user);
  };

  const logout = () => {
    localStorage.removeItem('sgit_access_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
