"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

import { useAuth } from "@/components/AuthProvider";
import { logoutUser } from "@/services/api";
import { isAdmin } from "@/services/auth";
import type { AuthUserDto } from "@/types";

export const ACCOUNT_MENU_ID = "auth-account-menu";

export type AccountMenuEntry = {
  key: "profile" | "admin" | "admin-users" | "logout";
  label: string;
  href?: string;
};

// Пункты меню аккаунта: управление контентом доступно только администратору.
export function accountMenuItems(user: AuthUserDto | null): AccountMenuEntry[] {
  if (!user) {
    return [];
  }

  const items: AccountMenuEntry[] = [
    { key: "profile", label: "Профиль", href: "/profile" }
  ];

  if (isAdmin(user)) {
    items.push({ key: "admin", label: "Управление контентом", href: "/admin/content" });
    items.push({ key: "admin-users", label: "Пользователи", href: "/admin/users" });
  }

  items.push({ key: "logout", label: "Выйти" });
  return items;
}

type AuthStatusViewProps = {
  loading: boolean;
  user: AuthUserDto | null;
  loginHref: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onLogout: () => void;
  menuRef?: RefObject<HTMLDivElement | null>;
  triggerRef?: RefObject<HTMLButtonElement | null>;
};

// Презентационная часть: загрузка, гостевая ссылка входа и меню аккаунта.
export function AuthStatusView({
  loading,
  user,
  loginHref,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onLogout,
  menuRef,
  triggerRef
}: AuthStatusViewProps) {
  if (loading) {
    return (
      <span
        aria-label="Проверяем сессию"
        className="block h-11 w-[72px] animate-pulse rounded-[2px] bg-white/[0.07]"
        role="status"
      />
    );
  }

  if (!user) {
    return (
      <Link
        className="inline-flex min-h-11 items-center gap-4 px-3 text-[13px] text-paper transition hover:text-acid"
        href={loginHref}
      >
        Войти ↗
      </Link>
    );
  }

  const admin = isAdmin(user);
  const items = accountMenuItems(user);

  return (
    <div className="flex items-center gap-1">
      <div className="relative min-w-0" ref={menuRef}>
        <button
          aria-controls={menuOpen ? ACCOUNT_MENU_ID : undefined}
          aria-expanded={menuOpen}
          className={`inline-flex min-h-11 min-w-0 max-w-44 items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-semibold transition ${
            admin ? "border border-acid text-paper hover:bg-acid hover:text-ink" : "bg-white/[0.06] text-white/72 hover:bg-white/[0.1]"
          }`}
          onClick={onToggleMenu}
          ref={triggerRef}
          type="button"
        >
          {admin && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-acid" />}
          <span className="min-w-0 truncate">@{user.username}</span>
          <span
            aria-hidden="true"
            className={`shrink-0 text-[10px] transition-transform ${menuOpen ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </button>
        {menuOpen && (
          <div
            className="absolute right-0 top-[calc(100%+4px)] z-50 grid w-56 max-w-[calc(100vw-2.5rem)] gap-0.5 rounded-[2px] border border-line bg-surface p-1 shadow-hud"
            id={ACCOUNT_MENU_ID}
          >
            {items.map((item) =>
              item.href ? (
                <Link
                  className="flex min-h-11 items-center rounded-[2px] px-3 text-xs font-semibold text-white/72 transition hover:bg-white/[0.06] hover:text-white"
                  href={item.href}
                  key={item.key}
                  onClick={onCloseMenu}
                >
                  {item.label}
                </Link>
              ) : (
                <button
                  className="flex min-h-11 items-center rounded-[2px] px-3 text-left text-xs font-semibold text-white/72 transition hover:bg-white/[0.06] hover:text-white"
                  key={item.key}
                  onClick={onLogout}
                  type="button"
                >
                  {item.label}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AuthStatus() {
  const router = useRouter();
  const pathname = usePathname();
  const [currentPath, setCurrentPath] = useState("/");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { loading, user } = useAuth();
  const loginHref = useMemo(
    () => `/login?redirectTo=${encodeURIComponent(currentPath)}`,
    [currentPath]
  );

  useEffect(() => {
    setCurrentPath(`${pathname}${window.location.search}`);
  }, [pathname]);

  // Меню закрывается при переходе на другую страницу.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Меню закрывается, если сессия пропала или еще проверяется.
  useEffect(() => {
    if (loading || !user) {
      setMenuOpen(false);
    }
  }, [loading, user]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      setMenuOpen(false);
      triggerRef.current?.focus();
    };

    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);

    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    setMenuOpen(false);
    logoutUser();
    router.replace("/");
    router.refresh();
  };

  return (
    <AuthStatusView
      loading={loading}
      loginHref={loginHref}
      menuOpen={menuOpen}
      menuRef={menuRef}
      onCloseMenu={() => setMenuOpen(false)}
      onLogout={handleLogout}
      onToggleMenu={() => setMenuOpen((current) => !current)}
      triggerRef={triggerRef}
      user={user}
    />
  );
}
