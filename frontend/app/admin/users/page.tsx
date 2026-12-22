"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { AdminGuard } from "@/components/AdminGuard";
import { useAuth } from "@/components/AuthProvider";
import { SiteFooter } from "@/components/SiteFooter";
import {
  AdminAchievementsView,
  AdminUserDetailsView,
  AdminUsersSearchView
} from "@/components/admin/AdminUsers";
import {
  getAdminUserAchievements,
  searchAdminUsers,
  setAdminUserAchievement,
  setAdminUserBanned
} from "@/services/api";
import {
  adminAchievementSuccessMessage,
  adminActionErrorMessage,
  normalizeAdminBanReason
} from "@/services/adminUsers";
import type { AdminUserAchievementsDto, AdminUserSearchDto } from "@/types";

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 350;

export default function AdminUsersPage() {
  return <AdminGuard><AdminUsersWorkspace /></AdminGuard>;
}

function AdminUsersWorkspace() {
  const { user: currentUser } = useAuth();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdminUserSearchDto[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedUser, setSelectedUser] = useState<AdminUserSearchDto | null>(null);

  const [achievements, setAchievements] = useState<AdminUserAchievementsDto | null>(null);
  const [achievementsLoading, setAchievementsLoading] = useState(false);
  const [achievementsError, setAchievementsError] = useState("");
  const [achievementsAttempt, setAchievementsAttempt] = useState(0);
  const [achievementsBusy, setAchievementsBusy] = useState(false);
  const [achievementsBusyCode, setAchievementsBusyCode] = useState<string | null>(null);
  const [achievementActionError, setAchievementActionError] = useState("");
  const [achievementActionSuccess, setAchievementActionSuccess] = useState("");

  const [banBusy, setBanBusy] = useState(false);
  const [banError, setBanError] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banConfirming, setBanConfirming] = useState(false);

  const active = useRef(true);
  const searchController = useRef<AbortController | null>(null);
  const searchVersion = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const selectionVersion = useRef(0);
  const achievementsController = useRef<AbortController | null>(null);
  const achievementsBusyRef = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      searchVersion.current += 1;
      searchController.current?.abort();
      achievementsController.current?.abort();
      if (searchTimer.current) {
        clearTimeout(searchTimer.current);
        searchTimer.current = null;
      }
      achievementsBusyRef.current = false;
    };
  }, []);

  const runSearch = useCallback(async (text: string) => {
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    const version = ++searchVersion.current;
    const current = () => active.current && version === searchVersion.current && !controller.signal.aborted;
    setSearching(true);
    setSearchError("");
    setResults(null);
    try {
      const users = await searchAdminUsers(text, controller.signal);
      if (current()) setResults(users);
    } catch (error) {
      if (current()) setSearchError(adminActionErrorMessage(error, "Поиск недоступен. Попробуйте ещё раз."));
    } finally {
      if (current()) setSearching(false);
    }
  }, []);

  useEffect(() => {
    const text = query.trim();
    if (searchTimer.current) {
      clearTimeout(searchTimer.current);
      searchTimer.current = null;
    }
    if (text.length < SEARCH_MIN_LENGTH) return;
    searchTimer.current = setTimeout(() => {
      searchTimer.current = null;
      void runSearch(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (searchTimer.current) {
        clearTimeout(searchTimer.current);
        searchTimer.current = null;
      }
    };
  }, [query, runSearch]);

  function handleQueryChange(value: string) {
    searchController.current?.abort();
    searchVersion.current += 1;
    setQuery(value);
    setSearching(false);
    setSearchError("");
    setResults(null);
  }

  function handleSearchSubmit() {
    if (searchTimer.current) {
      clearTimeout(searchTimer.current);
      searchTimer.current = null;
    }
    const text = query.trim();
    if (text.length < SEARCH_MIN_LENGTH) {
      searchController.current?.abort();
      searchVersion.current += 1;
      setSearching(false);
      setResults(null);
      return;
    }
    void runSearch(text);
  }

  function handleSearchRetry() {
    const text = query.trim();
    if (text.length >= SEARCH_MIN_LENGTH) void runSearch(text);
  }

  function resetSelectionState() {
    selectionVersion.current += 1;
    achievementsController.current?.abort();
    achievementsController.current = null;
    achievementsBusyRef.current = false;
    setAchievements(null);
    setAchievementsLoading(false);
    setAchievementsError("");
    setAchievementsAttempt(0);
    setAchievementsBusy(false);
    setAchievementsBusyCode(null);
    setAchievementActionError("");
    setAchievementActionSuccess("");
    setBanBusy(false);
    setBanError("");
    setBanConfirming(false);
    setBanReason("");
  }

  function handleSelectUser(user: AdminUserSearchDto) {
    if (selectedUser?.id === user.id) return;
    selectedIdRef.current = user.id;
    resetSelectionState();
    setSelectedUser(user);
  }

  useEffect(() => {
    const target = selectedUser;
    if (!target) return;
    const controller = new AbortController();
    achievementsController.current = controller;
    const version = selectionVersion.current;
    const userId = target.id;

    setAchievements(null);
    setAchievementsLoading(true);
    setAchievementsError("");
    setAchievementActionError("");
    setAchievementActionSuccess("");
    achievementsBusyRef.current = false;
    setAchievementsBusy(false);
    setAchievementsBusyCode(null);

    void getAdminUserAchievements(userId, controller.signal)
      .then(data => {
        if (controller.signal.aborted || !active.current || selectionVersion.current !== version || selectedIdRef.current !== userId) {
          return;
        }
        setAchievements(data);
        setAchievementsLoading(false);
      })
      .catch(error => {
        if (controller.signal.aborted || !active.current || selectionVersion.current !== version || selectedIdRef.current !== userId) {
          return;
        }
        setAchievementsError(adminActionErrorMessage(error, "Не удалось загрузить достижения. Попробуйте ещё раз."));
        setAchievementsLoading(false);
      });

    return () => controller.abort();
  }, [achievementsAttempt, selectedUser?.id]);

  async function handleSetBanned(target: AdminUserSearchDto, banned: boolean) {
    if (banBusy || (banned && currentUser?.id === target.id)) return;
    const version = selectionVersion.current;
    setBanBusy(true);
    setBanError("");
    try {
      const reason = banned ? normalizeAdminBanReason(banReason) ?? undefined : undefined;
      const updated = await setAdminUserBanned(target.id, banned, reason);
      if (active.current) {
        setResults(previous => previous
          ? previous.map(item => item.id === updated.id ? { ...item, ...updated } : item)
          : previous);
      }
      if (active.current && selectionVersion.current === version && selectedIdRef.current === updated.id) {
        setSelectedUser(updated);
        setBanConfirming(false);
        setBanReason("");
      }
    } catch (error) {
      if (active.current && selectionVersion.current === version && selectedIdRef.current === target.id) {
        setBanError(adminActionErrorMessage(
          error,
          banned ? "Не удалось забанить пользователя." : "Не удалось разбанить пользователя."
        ));
      }
    } finally {
      if (active.current && selectionVersion.current === version && selectedIdRef.current === target.id) {
        setBanBusy(false);
      }
    }
  }

  async function handleSetAchievement(code: string, granted: boolean | null) {
    const target = selectedUser;
    if (!target || achievementsBusyRef.current) return;
    const version = selectionVersion.current;
    const item = achievements?.items.find(entry => entry.code === code);
    achievementsBusyRef.current = true;
    setAchievementsBusy(true);
    setAchievementsBusyCode(code);
    setAchievementActionError("");
    setAchievementActionSuccess("");
    try {
      const updated = await setAdminUserAchievement(target.id, code, granted);
      if (active.current && selectionVersion.current === version && selectedIdRef.current === target.id) {
        setAchievements(updated);
        setAchievementActionSuccess(adminAchievementSuccessMessage(item?.title ?? code, granted));
      }
    } catch (error) {
      if (active.current && selectionVersion.current === version && selectedIdRef.current === target.id) {
        setAchievementActionError(adminActionErrorMessage(error, "Не удалось изменить достижение. Попробуйте ещё раз."));
      }
    } finally {
      if (active.current && selectionVersion.current === version && selectedIdRef.current === target.id) {
        achievementsBusyRef.current = false;
        setAchievementsBusy(false);
        setAchievementsBusyCode(null);
      }
    }
  }

  const isSelf = selectedUser !== null && currentUser?.id === selectedUser.id;

  return <main className="kit-shell kit-admin">
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col">
      <section className="relative mt-4 flex-1 border border-line bg-ink" id="main-content" tabIndex={-1}>
        <header className="grid gap-4 border-b border-line bg-surface p-4 text-paper sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6">
          <div>
            <p className="qlc-eyebrow text-muted">QLC / Пользователи</p>
            <h1 className="mt-2 font-display !text-2xl font-medium leading-tight">
              Пользователи<span className="text-[#B3ACFF]">.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
              Найдите пользователя, чтобы управлять достижениями и блокировкой аккаунта.
            </p>
          </div>
          <div className="grid justify-items-start gap-4 sm:justify-items-end">
            <Link
              className="inline-flex min-h-10 items-center border-b border-line/30 text-xs font-semibold transition hover:border-paper"
              href="/"
            >
              На сайт ↗
            </Link>
          </div>
        </header>

        <div className="kit-admin-users-layout">
          <AdminUsersSearchView
            error={searchError}
            onQueryChange={handleQueryChange}
            onRetry={handleSearchRetry}
            onSelect={handleSelectUser}
            onSubmit={handleSearchSubmit}
            query={query}
            results={results}
            searching={searching}
            selectedId={selectedUser?.id ?? null}
          />

          <div className="kit-admin-users-workspace">
            {selectedUser
              ? <>
                <AdminUserDetailsView
                  banConfirming={banConfirming}
                  banReason={banReason}
                  busy={banBusy}
                  error={banError}
                  isSelf={isSelf}
                  onBanReasonChange={setBanReason}
                  onCancelBan={() => setBanConfirming(false)}
                  onConfirmBan={() => void handleSetBanned(selectedUser, true)}
                  onRequestBan={() => {
                    setBanError("");
                    setBanConfirming(true);
                  }}
                  onUnban={() => void handleSetBanned(selectedUser, false)}
                  user={selectedUser}
                />
                <AdminAchievementsView
                  actionError={achievementActionError}
                  actionSuccess={achievementActionSuccess}
                  busy={achievementsBusy}
                  busyCode={achievementsBusyCode}
                  data={achievements}
                  error={achievementsError}
                  loading={achievementsLoading}
                  onRetry={() => setAchievementsAttempt(value => value + 1)}
                  onSet={(code, granted) => void handleSetAchievement(code, granted)}
                />
              </>
              : <section aria-label="Выбранный пользователь" className="kit-admin-users-panel">
                <p className="kit-admin-users-empty">
                  Найдите и выберите пользователя из списка, чтобы управлять банами и достижениями.
                </p>
              </section>}
          </div>
        </div>
      </section>
    </div>
    <div className="mx-auto w-full max-w-7xl">
      <SiteFooter />
    </div>
  </main>;
}
