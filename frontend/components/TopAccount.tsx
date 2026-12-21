"use client";

import { usePathname } from "next/navigation";

import { AuthStatus } from "@/components/AuthStatus";

const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

export function TopAccount() {
  const pathname = usePathname();
  if (AUTH_PATHS.includes(pathname)) return null;
  return (
    <div className="kit-top-account">
      <AuthStatus />
    </div>
  );
}
