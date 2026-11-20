import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api";

export type User = { email: string; name: string };
type Ctx = {
  user: User | null | undefined; // undefined while the first check is running
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    api.me().then((r) => setUser(r.user)).catch(() => setUser(null));
    const onUnauth = () => setUser(null);
    window.addEventListener("dw:unauth", onUnauth);
    return () => window.removeEventListener("dw:unauth", onUnauth);
  }, []);

  const login = useCallback(async (email: string, password: string) => setUser((await api.login(email, password)).user), []);
  const register = useCallback(async (name: string, email: string, password: string) =>
    setUser((await api.register(name, email, password)).user), []);
  const logout = useCallback(async () => { try { await api.logout(); } finally { setUser(null); } }, []);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
