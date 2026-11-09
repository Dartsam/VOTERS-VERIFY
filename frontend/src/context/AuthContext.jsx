// src/context/AuthContext.jsx
// ─────────────────────────────────────────────────────────
//  Global admin authentication state.
//  Wraps the entire app in App.jsx.
//
//  Provides: { admin, token, login, logout, loading }
//  Any component can call: const { admin } = useAuth()
// ─────────────────────────────────────────────────────────
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/auth.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin,   setAdmin]   = useState(null);
  const [loading, setLoading] = useState(true); // true while checking stored token

  // On first load — check if there's a stored token and validate it
  useEffect(() => {
    const token = localStorage.getItem('vv_admin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    // Validate token is still good by fetching /auth/me
    authApi.me()
      .then(res => setAdmin(res.data))
      .catch(() => localStorage.removeItem('vv_admin_token'))
      .finally(() => setLoading(false));
  }, []);

  // Called after successful login
  const login = useCallback((token, adminData) => {
    localStorage.setItem('vv_admin_token', token);
    setAdmin(adminData);
  }, []);

  // Called on logout button
  const logout = useCallback(() => {
    localStorage.removeItem('vv_admin_token');
    setAdmin(null);
  }, []);

  return (
    <AuthContext.Provider value={{ admin, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook — import this in any component
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
