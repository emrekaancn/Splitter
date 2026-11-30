import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, setAuthToken, setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    try {
      await AsyncStorage.multiRemove(['token', 'user']);
    } catch (error) {
      console.error('Logout error:', error);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    loadStoredAuth();
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const saveSession = async (data) => {
    setAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem('token', data.token);
    await AsyncStorage.setItem('user', JSON.stringify(data.user));
  };

  const loadStoredAuth = async () => {
    try {
      const [storedToken, storedUser] = await withTimeout(
        Promise.all([
          AsyncStorage.getItem('token'),
          AsyncStorage.getItem('user'),
        ]),
        4000,
      );
      
      if (storedToken && storedUser) {
        setAuthToken(storedToken);
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        refreshCurrentUser();
      }
    } catch (error) {
      console.error('Error loading stored auth:', error);
      setAuthToken(null);
      setToken(null);
      setUser(null);
      AsyncStorage.removeItem('token').catch(() => {});
      AsyncStorage.removeItem('user').catch(() => {});
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        auth: false,
        body: { email: normalizeEmail(email), password },
        errorMessage: 'E-posta veya şifre hatalı',
      });

      await saveSession(data);
      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message };
    }
  };

  const register = async (username, password, email, name) => {
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        auth: false,
        body: { username, password, email: normalizeEmail(email), name },
        errorMessage: 'Kayıt yapılamadı',
      });

      await saveSession(data);
      return { success: true };
    } catch (error) {
      console.error('Register error:', error);
      return { success: false, error: error.message };
    }
  };

  // Kayıtlı oturumu sunucuda doğrular ve kullanıcı bilgisini tazeler. Token geçersizse 401 → logout.
  const refreshCurrentUser = async () => {
    try {
      const data = await apiFetch('/api/auth/me');
      if (data?.user) {
        setUser(data.user);
        await AsyncStorage.setItem('user', JSON.stringify(data.user));
      }
    } catch (error) {
      // Ağ hatasında çevrimdışı kalan oturumu koru; 401 durumunu client zaten ele aldı.
    }
  };

  const updateUser = async (nextUser) => {
    try {
      setUser(nextUser);
      await AsyncStorage.setItem('user', JSON.stringify(nextUser));
      return { success: true };
    } catch (error) {
      console.error('Update user error:', error);
      return { success: false, error: error.message };
    }
  };

  const value = {
    user,
    token,
    loading,
    login,
    register,
    logout,
    updateUser,
    isAuthenticated: !!token,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;

function normalizeEmail(email) {
  return (email ?? '').trim().toLowerCase();
}

function withTimeout(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Stored auth read timed out')), timeoutMs);
    }),
  ]);
}
