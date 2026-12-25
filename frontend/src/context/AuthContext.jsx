import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const saved = localStorage.getItem('ftu_user');
    return saved ? JSON.parse(saved) : null;
  } catch {
    localStorage.removeItem('ftu_user');
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem('ftu_token') || null);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sessionAlert, setSessionAlert] = useState(null);

  const fetchRoster = useCallback(
    async (activeToken = token) => {
      try {
        if (activeToken) {
          const res = await fetch('/api/users/directory', {
            headers: { Authorization: `Bearer ${activeToken}` }
          });
          if (res.ok) {
            const data = await res.json();
            setRoster(data);
            return;
          }
        }

        const res = await fetch('/api/auth/roster');
        if (res.ok) {
          const data = await res.json();
          setRoster(data);
        }
      } catch (err) {
        console.error('Failed to fetch roster:', err);
      }
    },
    [token]
  );

  useEffect(() => {
    fetchRoster(token);
  }, [token, fetchRoster]);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch {}

    localStorage.removeItem('ftu_token');
    localStorage.removeItem('ftu_user');
    setToken(null);
    setUser(null);
  }, [token]);

  useEffect(() => {
    async function verifyToken() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const userData = await res.json();
          setUser(userData);
          localStorage.setItem('ftu_user', JSON.stringify(userData));
        } else {
          logout();
        }
      } catch (err) {
        console.error('Auth verification error:', err);
      } finally {
        setLoading(false);
      }
    }

    verifyToken();
  }, [token, logout]);

  const login = useCallback(async (name, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Login failed');
    }

    localStorage.setItem('ftu_token', data.token);
    localStorage.setItem('ftu_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    setSessionAlert(null);
    return data.user;
  }, []);

  const handleForcedLogout = useCallback((reason) => {
    localStorage.removeItem('ftu_token');
    localStorage.removeItem('ftu_user');
    setToken(null);
    setUser(null);
    setSessionAlert(reason || 'Your session has been terminated from another device.');
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      roster,
      loading,
      sessionAlert,
      setSessionAlert,
      login,
      logout,
      handleForcedLogout,
      refreshRoster: fetchRoster
    }),
    [user, token, roster, loading, sessionAlert, login, logout, handleForcedLogout, fetchRoster]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
