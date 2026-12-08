import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Customer, User, UserRole } from '../types.ts';
import { apiFetch, setAuthToken } from '../utils/api.ts';

interface AuthContextValue {
  user: User | null;
  customer: Customer | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; password: string; document: string; phone: string; type: 'PF' | 'PJ' }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: User; customer: Customer | null }>('/api/auth/me');
      setUser(res.user);
      setCustomer(res.customer);
    } catch {
      setUser(null);
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiFetch<{ token: string; user: User; customer: Customer | null }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setCustomer(res.customer);
    return res.user;
  };

  const register = async (data: {
    name: string;
    email: string;
    password: string;
    document: string;
    phone: string;
    type: 'PF' | 'PJ';
  }): Promise<User> => {
    const res = await apiFetch<{ token: string; user: User; customer: Customer | null }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setCustomer(res.customer);
    return res.user;
  };

  const logout = async (): Promise<void> => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setUser(null);
    setCustomer(null);
  };

  const hasRole = (...roles: UserRole[]): boolean => {
    return Boolean(user && roles.includes(user.role));
  };

  return (
    <AuthContext.Provider value={{ user, customer, loading, login, register, logout, refreshUser, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
