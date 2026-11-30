import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const AuthContext = createContext(null);

const CSRF_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('signin'); // 'signin' | 'register' | 'reset'

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (!res.ok) {
        return;
      }
      const data = await res.json();
      setUser(data.user || null);
    } catch {
      // Keep current state on transient network errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const openAuthModal = useCallback((mode = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(async ({ email, password }) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: CSRF_HEADERS,
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Sign in failed.' };
      }
      setUser(data.user || null);
      setAuthModalOpen(false);
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Unable to reach server.' };
    }
  }, []);

  const register = useCallback(async ({ name, email, phone, address, password }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: CSRF_HEADERS,
        credentials: 'same-origin',
        body: JSON.stringify({ name, email, phone, address, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Registration failed.' };
      }
      setUser(data.user || null);
      setAuthModalOpen(false);
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Unable to reach server.' };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
    } catch {
      // Clear local state regardless
    }
    setUser(null);
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: CSRF_HEADERS,
        credentials: 'same-origin',
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not initiate password reset.' };
      }
      return {
        ok: true,
        message: data.message,
        devResetCode: data.devResetCode || null,
      };
    } catch {
      return { ok: false, error: 'Unable to reach server.' };
    }
  }, []);

  const resetPassword = useCallback(async ({ email, code, newPassword }) => {
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: CSRF_HEADERS,
        credentials: 'same-origin',
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Password reset failed.' };
      }
      setUser(null);
      return { ok: true, message: data.message };
    } catch {
      return { ok: false, error: 'Unable to reach server.' };
    }
  }, []);

  const isAdmin = Boolean(user && user.role === 'admin');

  const value = useMemo(
    () => ({
      user,
      isAdmin,
      isLoading,
      authModalOpen,
      authModalMode,
      setAuthModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      logout,
      requestPasswordReset,
      resetPassword,
    }),
    [
      user,
      isAdmin,
      isLoading,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      logout,
      requestPasswordReset,
      resetPassword,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
