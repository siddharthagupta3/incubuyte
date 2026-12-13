import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getStoredToken,
  isTokenExpired,
  login as apiLogin,
  register as apiRegister,
  setUnauthorizedHandler,
  verifyLogin as apiVerifyLogin,
  storeToken,
} from '../lib/api';
import type {
  AuthResult,
  LoginResult,
  PublicUser,
  RegisterResult,
} from '../types';

interface AuthState {
  user: PublicUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyLogin: (email: string, otp: string) => Promise<AuthResult>;
  register: (name: string, email: string, password: string) => Promise<RegisterResult>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

const USER_KEY = 'incubyte.user';

function clearStoredSession(): void {
  storeToken(null);
  localStorage.removeItem(USER_KEY);
}

function readStoredUser(): PublicUser | null {
  try {
    const token = getStoredToken();
    if (!token || isTokenExpired(token)) {
      clearStoredSession();
      return null;
    }
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as PublicUser) : null;
  } catch {
    clearStoredSession();
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(readStoredUser);

  const persist = useCallback((token: string, nextUser: PublicUser) => {
    storeToken(token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const result = await apiLogin({ email, password });
      if ('token' in result) {
        persist(result.token, result.user);
      }
      return result;
    },
    [persist]
  );

  const verifyLogin = useCallback(
    async (email: string, otp: string): Promise<AuthResult> => {
      const result = await apiVerifyLogin({ email, otp });
      persist(result.token, result.user);
      return result;
    },
    [persist]
  );

  const register = useCallback(
    async (name: string, email: string, password: string): Promise<RegisterResult> => {
      return apiRegister({ name, email, password });
    },
    []
  );

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isAdmin: user?.role === 'admin',
      login,
      verifyLogin,
      register,
      logout,
    }),
    [user, login, verifyLogin, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
