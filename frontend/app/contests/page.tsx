"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageState } from "@/components/PageState";
import { SiteFooter } from "@/components/SiteFooter";
import { Alert, Button, ButtonLink, StatusBadge } from "@/components/ui";
import { getMyContests, getMyRating } from "@/services/api";
import {
  canCreateContest,
  CONTEST_CREATE_MIN_RATING,
  contestStatusLabel,
  contestWindowStatus,
  formatContestDateTime
} from "@/services/contests";
import type { ContestDto, ContestStatus } from "@/types";

function statusTone(status: ContestStatus) {
  if (status === "ACTIVE") return "success" as const;
  if (status === "UPCOMING") return "info" as const;
  return "neutral" as const;
}

export default function ContestsPage() {
  const router = useRouter();
  const { loading: authLoading, user } = useAuth();
  const [contests, setContests] = useState<ContestDto[] | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [ratingError, setRatingError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirectTo=%2Fcontests");
      return;
    }

    const controller = new AbortController();
    let ignore = false;
    setLoading(true);
    setError("");
    setRating(null);
    setRatingError("");
    setContests(null);

    void Promise.allSettled([
      getMyContests(controller.signal),
      getMyRating(controller.signal)
    ]).then(([contestsResult, ratingResult]) => {
      if (ignore) return;
      if (contestsResult.status === "fulfilled") {
        setContests(contestsResult.value);
      } else if (!controller.signal.aborted) {
        setError(contestsResult.reason instanceof Error ? contestsResult.reason.message : "Не удалось загрузить контесты.");
      }
      if (ratingResult.status === "fulfilled") {
        setRating(ratingResult.value.rating);
      } else if (!controller.signal.aborted) {
        setRatingError("Не удалось получить рейтинг.");
      }
      setLoading(false);
    });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [attempt, authLoading, router, user?.id]);

  if (authLoading || !user) {
    return <PageState
      eyebrow={authLoading ? "Загрузка" : "Требуется вход"}
      showLoginAction={!authLoading}
      showPrimaryAction={false}
      title={authLoading ? "Загрузка..." : "Требуется вход"}
      text={authLoading ? "Проверяем сессию." : "Войдите в аккаунт, чтобы увидеть свои контесты."}
    />;
  }

  if (loading) {
    return <PageState eyebrow="Загрузка" title="Загрузка..." text="Получаем список контестов." />;
  }

  const list = contests ?? [];
  const now = Date.now();

  return <div className="kit-shell"><main className="kit-page" id="main-content" tabIndex={-1}>
    <div className="kit-back-row"><Link className="qlc-text-link" href="/profile">← В профиль</Link></div>
    <header className="kit-contest-page-header">
      <div>
        <p className="qlc-eyebrow text-muted">Соревнования</p>
        <h1>Контесты</h1>
        <p className="kit-lead">Приватные ICPC-контесты: решайте задачи на время и следите за таблицей лидеров.</p>
      </div>
      {rating !== null && canCreateContest(rating)
        ? <ButtonLink href="/contests/new">Создать контест →</ButtonLink>
        : <div className="kit-contest-create-note">
          {ratingError
            ? <p role="status">{ratingError}</p>
            : <p>Создавать приватные контесты могут пользователи с рейтингом выше {CONTEST_CREATE_MIN_RATING.toLocaleString("ru-RU")}.{rating !== null ? ` Ваш рейтинг: ${rating.toLocaleString("ru-RU")}.` : ""}</p>}
          {ratingError && <button className="qlc-text-link text-acid" type="button" onClick={() => setAttempt((value) => value + 1)}>Повторить →</button>}
        </div>}
    </header>

    {error && <Alert title="Не удалось загрузить контесты" tone="danger">
      <p>{error}</p>
      <Button className="mt-4" variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Повторить загрузку</Button>
    </Alert>}

    {!error && list.length === 0 && <Alert title="Пока нет контестов" tone="neutral">
      <p>Создайте первый приватный контест или присоединитесь по ссылке-приглашению.</p>
    </Alert>}

    {!error && list.length > 0 && <ul className="kit-contest-list">
      {list.map((contest) => {
        const status = contestWindowStatus(contest.startAt, contest.endAt, now) ?? contest.status;
        return <li key={contest.id}>
          <Link className="kit-contest-card" href={`/contests/${contest.id}`}>
            <div className="kit-contest-card-head">
              <h2>{contest.title}</h2>
              <StatusBadge tone={statusTone(status)}>{contestStatusLabel(status)}</StatusBadge>
            </div>
            <dl className="kit-contest-meta">
              <div><dt>Старт</dt><dd>{formatContestDateTime(contest.startAt)}</dd></div>
              <div><dt>Задач</dt><dd>{contest.tasks.length}</dd></div>
              <div><dt>Участников</dt><dd>{contest.participantCount}</dd></div>
            </dl>
            <div className="kit-contest-card-foot">
              <span className="kit-contest-card-foot-info">
                <span>Жюри: @{contest.createdByUsername}</span>
                <span className="kit-contest-card-flag">{contest.organizerParticipates ? "Жюри участвует" : "Жюри не участвует"}</span>
                {contest.jurySeesSubmissions && <span className="kit-contest-card-flag is-warning">Видит все посылки</span>}
                {contest.isCreator && <span className="kit-contest-card-flag">Вы создатель</span>}
              </span>
              <span className="kit-contest-card-hint" aria-hidden="true">Открыть →</span>
            </div>
          </Link>
        </li>;
      })}
    </ul>}
  </main><SiteFooter /></div>;
}
