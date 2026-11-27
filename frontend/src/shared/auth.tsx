import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, tokenStore } from "./api";

export type User = {
  id: number;
  name: string;
  email: string;
  role: "customer" | "agent" | "admin";
};

type Ctx = {
  user: User | null;
  ready: boolean;
  login: (e: string, p: string) => Promise<User>;
  register: (n: string, e: string, p: string) => Promise<User>;
  logout: () => void;
};

const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);
export const isStaff = (u: User | null) => !!u && u.role !== "customer";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const logout = () => {
    tokenStore.clear();
    setUser(null);
  };

  useEffect(() => {
    window.addEventListener("auth:expired", logout);
    if (!tokenStore.get()) {
      setReady(true);
      return;
    }
    api<User>("/api/auth/me")
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setReady(true));
    return () => window.removeEventListener("auth:expired", logout);
  }, []);

  const finish = (r: any) => {
    tokenStore.set(r.access_token);
    setUser(r.user);
    return r.user as User;
  };

  const login = async (email: string, password: string) =>
    finish(
      await api("/api/auth/login", {
        method: "POST",
        body: { email, password },
      })
    );

  const register = async (name: string, email: string, password: string) =>
    finish(
      await api("/api/auth/register", {
        method: "POST",
        body: { name, email, password },
      })
    );

  return (
    <AuthCtx.Provider value={{ user, ready, login, register, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}
