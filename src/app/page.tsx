"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function HomePage() {
  const { user, loading, defaultRouteForRole } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (user) {
        router.replace(defaultRouteForRole(user.role));
      } else {
        router.replace("/login");
      }
    }
  }, [user, loading, router, defaultRouteForRole]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F9FF] dark:bg-slate-950">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#1E88E5] border-t-transparent" />
    </div>
  );
}
