"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiFetch } from "@/lib/api";
import { StaffUser, UserRole } from "@/lib/types";

interface AuthContextValue {
  user: StaffUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<StaffUser>;
  logout: () => void;
  defaultRouteForRole: (role: UserRole) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function defaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin";
    case "RECEPTION":
      return "/reception";
    case "KITCHEN":
      return "/kitchen";
    case "WAITER":
      return "/waiter";
    default:
      return "/admin";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem("smartserve_token");
    const storedUser = localStorage.getItem("smartserve_user");
    if (storedToken && storedUser) {
      setToken(storedToken);
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem("smartserve_user");
      }
      apiFetch<{ success: boolean; data: { _id: string; name: string; email: string; role: UserRole; assignedZones?: string[] } }>("/auth/me")
        .then((res) => {
          const u: StaffUser = {
            id: res.data._id,
            name: res.data.name,
            email: res.data.email,
            role: res.data.role,
            assignedZones: res.data.assignedZones,
          };
          setUser(u);
          localStorage.setItem("smartserve_user", JSON.stringify(u));
        })
        .catch(() => {
          localStorage.removeItem("smartserve_token");
          localStorage.removeItem("smartserve_user");
          setToken(null);
          setUser(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ success: boolean; data: { token: string; user: StaffUser } }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    localStorage.setItem("smartserve_token", res.data.token);
    localStorage.setItem("smartserve_user", JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("smartserve_token");
    localStorage.removeItem("smartserve_user");
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, defaultRouteForRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
