import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, setCsrfToken } from '../api';
import type { User } from '../types';

export type ToastType = 'info' | 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface MeResponse {
  user: User | null;
  csrfToken: string;
  dietaryTags: string[];
  mealPeriods: string[];
}

interface AppContextValue {
  user: User | null;
  setUser: (u: User | null) => void;
  dietaryTags: string[];
  mealPeriods: string[];
  authReady: boolean;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
  toast: (message: string, type?: ToastType) => void;
  toasts: ToastItem[];
  confirmAction: (message: string) => Promise<boolean>;
  confirmMessage: string | null;
  resolveConfirm: (confirmed: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [mealPeriods, setMealPeriods] = useState<string[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);

  const nextToastId = useRef(1);
  const confirmResolver = useRef<((confirmed: boolean) => void) | null>(null);

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = nextToastId.current++;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api<MeResponse>('/api/me');
      setCsrfToken(data.csrfToken || '');
      setUser(data.user ?? null);
      setDietaryTags(data.dietaryTags ?? []);
      setMealPeriods(data.mealPeriods ?? []);
    } catch {
      setUser(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not sign out.', 'error');
      return;
    }
    setUser(null);
    await refreshMe();
    toast('Signed out.');
  }, [refreshMe, toast]);

  const confirmAction = useCallback((message: string) => {
    if (confirmResolver.current) {
      confirmResolver.current(false);
      confirmResolver.current = null;
    }
    return new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve;
      setConfirmMessage(message);
    });
  }, []);

  const resolveConfirm = useCallback((confirmed: boolean) => {
    const resolve = confirmResolver.current;
    confirmResolver.current = null;
    setConfirmMessage(null);
    if (resolve) {
      resolve(confirmed);
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        dietaryTags,
        mealPeriods,
        authReady,
        refreshMe,
        logout,
        toast,
        toasts,
        confirmAction,
        confirmMessage,
        resolveConfirm
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider.');
  }
  return ctx;
}
