// shared/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import client from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin,   setAdmin]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('vv_admin_token');
    if (!token) { setLoading(false); return; }
    client.get('/admin/auth/me')
      .then(res => setAdmin(res.data))
      .catch(() => localStorage.removeItem('vv_admin_token'))
      .finally(() => setLoading(false));
  }, []);

  const login  = useCallback((token, adminData) => {
    localStorage.setItem('vv_admin_token', token);
    setAdmin(adminData);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('vv_admin_token');
    setAdmin(null);
  }, []);

  return <AuthContext.Provider value={{ admin, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside <AuthProvider>');
  return ctx;
}
