"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/components/AuthProvider";
import { FriendsPanel } from "@/components/FriendsPanel";
import { PageState } from "@/components/PageState";
import { SiteFooter } from "@/components/SiteFooter";

export default function FriendsPage() {
  const router = useRouter();
  const { loading: authLoading, user } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?redirectTo=%2Ffriends");
    }
  }, [authLoading, router, user]);

  if (authLoading || !user) {
    return <PageState
      eyebrow={authLoading ? "Загрузка" : "Требуется вход"}
      showLoginAction={!authLoading}
      showPrimaryAction={false}
      title={authLoading ? "Загрузка..." : "Требуется вход"}
      text={authLoading ? "Проверяем сессию." : "Войдите в аккаунт, чтобы увидеть друзей."}
    />;
  }

  return <div className="kit-shell"><main className="kit-page" id="main-content" tabIndex={-1}>
    <div className="kit-back-row"><Link className="qlc-text-link" href="/profile">← В профиль</Link></div>
    <h1>Друзья</h1>
    <FriendsPanel key={user.id} userId={user.id} />
  </main><SiteFooter /></div>;
}
