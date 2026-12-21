"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageState } from "@/components/PageState";
import { Button, ButtonLink } from "@/components/ui";
import { joinContest } from "@/services/api";

function decodeToken(value: string | string[] | undefined): string {
  if (typeof value !== "string") return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ContestJoinPage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const rawToken = Array.isArray(params?.token) ? params.token[0] ?? "" : params?.token ?? "";
  const token = decodeToken(rawToken);
  const { loading: authLoading, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?redirectTo=${encodeURIComponent(`/contests/join/${rawToken}`)}`);
      return;
    }
    if (!token) {
      setError("Ссылка-приглашение некорректна.");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let ignore = false;
    setLoading(true);
    setError("");
    void joinContest(token, controller.signal).then((contest) => {
      if (ignore) return;
      router.replace(`/contests/${contest.id}`);
    }).catch((failure) => {
      if (ignore || controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : "Не удалось присоединиться к контесту.");
      setLoading(false);
    });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [attempt, authLoading, rawToken, router, token, user?.id]);

  if (authLoading || !user) {
    return <PageState
      eyebrow={authLoading ? "Загрузка" : "Требуется вход"}
      showLoginAction={!authLoading}
      showPrimaryAction={false}
      title={authLoading ? "Загрузка..." : "Требуется вход"}
      text={authLoading ? "Проверяем сессию." : "Войдите в аккаунт, чтобы присоединиться к контесту."}
    />;
  }

  if (loading) {
    return <PageState eyebrow="Загрузка" title="Присоединяемся к контесту" text="Проверяем ссылку-приглашение." />;
  }

  if (error) {
    return <PageState eyebrow="Ошибка" title="Не удалось присоединиться" text={error}>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={() => setAttempt((value) => value + 1)}>Повторить</Button>
        <ButtonLink href="/contests" variant="secondary">К контестам</ButtonLink>
      </div>
    </PageState>;
  }

  return <PageState eyebrow="Загрузка" title="Присоединяемся к контесту" text="Открываем контест." />;
}
