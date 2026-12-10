import * as React from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_UNAUTHORIZED_EVENT } from '../lib/api';

interface User {
  id: number;
  username: string;
  role: 'admin' | 'manager' | 'delivery_boy' | 'staff';
  email: string;
  /** Account still has an admin-set password; the user must choose their own first. */
  mustChangePassword?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  /** Call after the user has set their own password. */
  passwordChanged: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('token');
      const savedUser = localStorage.getItem('user');
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      }
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
    setLoading(false);
  }, []);

  const login = useCallback((newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }, []);

  const passwordChanged = useCallback(() => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mustChangePassword: false };
      localStorage.setItem('user', JSON.stringify(next));
      return next;
    });
  }, []);

  /** When the API returns 401 on a Bearer request, clear session so the user can sign in again. */
  useEffect(() => {
    const onApiUnauthorized = () => logout();
    window.addEventListener(API_UNAUTHORIZED_EVENT, onApiUnauthorized);
    return () => window.removeEventListener(API_UNAUTHORIZED_EVENT, onApiUnauthorized);
  }, [logout]);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, passwordChanged, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
