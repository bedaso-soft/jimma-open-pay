import { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getStoredSession,
  setStoredSession,
} from '../lib/api.js';
import { AuthContext } from './useAuth.js';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getStoredSession()?.user ?? null);
  const [personalAccount, setPersonalAccount] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredSession()?.accessToken));

  const syncMe = useCallback(async () => {
    const session = getStoredSession();
    if (!session?.accessToken) {
      setUser(null);
      setPersonalAccount(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setPersonalAccount(data.personalAccount ?? null);
      setStoredSession({
        ...getStoredSession(),
        user: data.user,
      });
    } catch {
      setStoredSession(null);
      setUser(null);
      setPersonalAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const session = getStoredSession();
    if (!session?.accessToken) {
      return undefined;
    }

    apiRequest('/auth/me')
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setPersonalAccount(data.personalAccount ?? null);
        setStoredSession({
          ...getStoredSession(),
          user: data.user,
        });
      })
      .catch(() => {
        if (!active) return;
        setStoredSession(null);
        setUser(null);
        setPersonalAccount(null);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (credentials) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
      auth: false,
    });
    setStoredSession({
      user: data.user,
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    });
    setUser(data.user);
    setPersonalAccount(data.personalAccount ?? null);
    return data;
  };

  const register = async (payload) => {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    });
    setStoredSession({
      user: data.user,
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    });
    setUser(data.user);
    setPersonalAccount(data.personalAccount ?? null);
    return data;
  };

  const logout = async () => {
    const session = getStoredSession();
    try {
      if (session?.refreshToken) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken: session.refreshToken },
          auth: false,
        });
      }
    } catch {
      // Clear local session even if token was already expired/revoked.
    } finally {
      setStoredSession(null);
      setUser(null);
      setPersonalAccount(null);
    }
  };

  const logoutAll = async () => {
    try {
      await apiRequest('/auth/logout-all', { method: 'POST' });
    } finally {
      setStoredSession(null);
      setUser(null);
      setPersonalAccount(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        personalAccount,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        logoutAll,
        refreshUser: syncMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
