"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { ContestJuryBadges } from "@/components/ContestJury";
import { ContestLeaderboard } from "@/components/ContestLeaderboard";
import { ContestSubmissions } from "@/components/ContestSubmissions";
import { InstantAnswerWorkspace } from "@/components/InstantAnswerWorkspace";
import { PageState } from "@/components/PageState";
import { SafeMarkdown } from "@/components/SafeMarkdown";
import { SiteFooter } from "@/components/SiteFooter";
import { Alert, Button, StatusBadge } from "@/components/ui";
import { getContest, getContestTask } from "@/services/api";
import {
  contestJoinUrl,
  contestStatusLabel,
  contestTaskTypeLabel,
  contestWindowStatus,
  formatContestCountdown,
  formatContestDateTime,
  formatContestDuration
} from "@/services/contests";
import type { ContestDto, ContestStatus, LearnerTaskDto } from "@/types";

const CodeLessonWorkspace = dynamic(() => import("@/components/CodeLessonWorkspace").then((module) => module.CodeLessonWorkspace), {
  ssr: false,
  loading: () => <p role="status" className="p-6 text-muted">Загружаем редактор…</p>
});

function statusTone(status: ContestStatus) {
  if (status === "ACTIVE") return "success" as const;
  if (status === "UPCOMING") return "info" as const;
  return "neutral" as const;
}

export default function ContestPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const rawId = Array.isArray(params?.id) ? params.id[0] ?? "" : params?.id ?? "";
  const contestId = Number(rawId);
  const validId = Number.isSafeInteger(contestId) && contestId > 0;
  const { loading: authLoading, user } = useAuth();

  const [contest, setContest] = useState<ContestDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const [selectedPosition, setSelectedPosition] = useState<number | null>(null);
  const [taskByPosition, setTaskByPosition] = useState<Record<number, LearnerTaskDto>>({});
  const [taskLoading, setTaskLoading] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [taskAttempt, setTaskAttempt] = useState(0);

  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);
  const refreshLeaderboard = useCallback((_taskId: number) => {
    setLeaderboardRefresh((value) => value + 1);
  }, []);

  const [origin, setOrigin] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?redirectTo=${encodeURIComponent(`/contests/${rawId}`)}`);
      return;
    }
    if (!validId) {
      setContest(null);
      setError("ID контеста должен быть положительным числом.");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let ignore = false;
    setLoading(true);
    setError("");
    setContest(null);
    setSelectedPosition(null);
    setTaskByPosition({});
    setTaskError("");
    void getContest(contestId, controller.signal).then((data) => {
      if (!ignore) {
        setContest(data);
        setNow(Date.now());
      }
    }).catch((failure) => {
      if (!ignore && !controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Не удалось загрузить контест.");
      }
    }).finally(() => {
      if (!ignore) setLoading(false);
    });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [attempt, authLoading, contestId, rawId, router, user?.id, validId]);

  useEffect(() => {
    if (!contest) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [contest]);

  const liveStatus: ContestStatus | null = contest
    ? contestWindowStatus(contest.startAt, contest.endAt, now) ?? contest.status
    : null;
  const started = liveStatus !== null && liveStatus !== "UPCOMING";
  const tasks = contest ? [...contest.tasks].sort((left, right) => left.position - right.position) : [];
  const activePosition = selectedPosition ?? tasks[0]?.position ?? null;

  useEffect(() => {
    if (!contest || !started || activePosition === null) return;
    if (taskByPosition[activePosition]) {
      setTaskLoading(false);
      setTaskError("");
      return;
    }
    const id = contest.id;
    const position = activePosition;
    const controller = new AbortController();
    let ignore = false;
    setTaskLoading(true);
    setTaskError("");
    void getContestTask(id, position, controller.signal).then((task) => {
      if (!ignore) setTaskByPosition((previous) => ({ ...previous, [position]: task }));
    }).catch((failure) => {
      if (!ignore && !controller.signal.aborted) {
        setTaskError(failure instanceof Error ? failure.message : "Не удалось загрузить задачу.");
      }
    }).finally(() => {
      if (!ignore) setTaskLoading(false);
    });
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [activePosition, contest, started, taskAttempt, taskByPosition]);

  if (authLoading || !user) {
    return <PageState
      eyebrow={authLoading ? "Загрузка" : "Требуется вход"}
      showLoginAction={!authLoading}
      showPrimaryAction={false}
      title={authLoading ? "Загрузка..." : "Требуется вход"}
      text={authLoading ? "Проверяем сессию." : "Войдите в аккаунт, чтобы открыть контест."}
    />;
  }

  if (loading) {
    return <PageState eyebrow="Загрузка" title="Загрузка..." text="Получаем данные контеста." />;
  }

  if (error || !contest || liveStatus === null) {
    return <PageState eyebrow="Ошибка" title="Контест недоступен" text={error || "Не удалось загрузить контест."}>
      {validId && <Button className="mt-4" onClick={() => setAttempt((value) => value + 1)}>Повторить загрузку</Button>}
      <div className="mt-4"><Link className="qlc-text-link" href="/contests">← К контестам</Link></div>
    </PageState>;
  }

  const activeTask = activePosition !== null ? taskByPosition[activePosition] ?? null : null;
  const activeOutline = activePosition !== null ? tasks.find((task) => task.position === activePosition) ?? null : null;
  const juryNotParticipating = contest.isCreator && !contest.organizerParticipates;
  const canSolve = !juryNotParticipating;
  const inviteUrl = contest.isCreator && contest.inviteToken
    ? contestJoinUrl(origin || (typeof window !== "undefined" ? window.location.origin : ""), contest.inviteToken)
    : null;

  const copyInvite = async () => {
    if (!inviteUrl) return;
    setInviteMessage("");
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(inviteUrl);
      setInviteMessage("Ссылка скопирована.");
    } catch {
      setInviteMessage("Не удалось скопировать автоматически. Скопируйте ссылку вручную.");
    }
  };

  return <div className="kit-shell"><main className="kit-page" id="main-content" tabIndex={-1}>
    <div className="kit-back-row"><Link className="qlc-text-link" href="/contests">← К контестам</Link></div>
    <header className="kit-contest-header">
      <div className="kit-contest-header-main">
        <div className="kit-contest-card-head">
          <h1>{contest.title}</h1>
          <StatusBadge tone={statusTone(liveStatus)}>{contestStatusLabel(liveStatus)}</StatusBadge>
        </div>
        <p className="kit-contest-hint">Жюри: @{contest.createdByUsername}</p>
        <ContestJuryBadges organizerParticipates={contest.organizerParticipates}
          jurySeesSubmissions={contest.jurySeesSubmissions} />
        <dl className="kit-contest-meta">
          <div><dt>Старт</dt><dd>{formatContestDateTime(contest.startAt)}</dd></div>
          <div><dt>Окончание</dt><dd>{formatContestDateTime(contest.endAt)}</dd></div>
          <div><dt>Длительность</dt><dd>{formatContestDuration(contest.durationMinutes)}</dd></div>
          <div><dt>Участников</dt><dd>{contest.participantCount}</dd></div>
        </dl>
      </div>
      {liveStatus !== "ENDED" && <div className="kit-contest-countdown">
        <span>{liveStatus === "UPCOMING" ? "До старта" : "До конца"}</span>
        <strong role="timer">{formatContestCountdown(liveStatus === "UPCOMING" ? contest.startAt : contest.endAt, now)}</strong>
      </div>}
    </header>

    {inviteUrl && <section className="kit-contest-invite" aria-labelledby="contest-invite-title">
      <h2 id="contest-invite-title">Приглашение участников</h2>
      <div className="kit-contest-invite-row">
        <input className="kit-input" type="text" readOnly value={inviteUrl} aria-label="Ссылка-приглашение"
          onFocus={(event) => event.target.select()} />
        <Button type="button" variant="secondary" onClick={() => void copyInvite()}>Скопировать ссылку</Button>
      </div>
      {inviteMessage && <p className="kit-contest-hint" role="status">{inviteMessage}</p>}
    </section>}

    {contest.descriptionMd && <section className="kit-contest-description" aria-label="Описание контеста">
      <SafeMarkdown markdown={contest.descriptionMd} />
    </section>}

    {liveStatus === "ENDED" && <Alert title="Контест завершён. Решения не идут в зачёт." tone="warning">
      <p>Задачи можно дорешать, но решения больше не попадут в таблицу лидеров контеста и не изменят общий рейтинг и прогресс.</p>
    </Alert>}

    {!started && <Alert title="Контест ещё не начался" tone="info">
      <p>Задачи откроются {formatContestDateTime(contest.startAt)}. До старта {formatContestCountdown(contest.startAt, now)}.</p>
    </Alert>}

    {started && <section className="kit-contest-tasks" aria-labelledby="contest-tasks-title">
      <div className="kit-contest-card-head">
        <h2 id="contest-tasks-title">Задачи контеста</h2>
        <span className="kit-contest-hint">Отправки в контесте не меняют общий рейтинг и прогресс обучения.</span>
      </div>
      {tasks.length === 0
        ? <Alert title="Задачи не добавлены" tone="neutral">В этом контесте пока нет задач.</Alert>
        : <>
          <nav aria-label="Выбор задачи контеста" className="kit-contest-task-picker">
            {tasks.map((task) => <button key={task.position} type="button"
              aria-pressed={activePosition === task.position}
              className={`kit-contest-task-button ${activePosition === task.position ? "is-active" : ""}`}
              onClick={() => setSelectedPosition(task.position)}>
              <span className="kit-contest-task-pos">{task.position}</span>
              <span className="kit-contest-task-name">{task.lessonName}</span>
              <span className="kit-contest-tag">{contestTaskTypeLabel(task.taskType)}</span>
              <span className="kit-contest-stars" aria-label={`Сложность ${task.difficulty} из 3`}>
                {"★".repeat(task.difficulty)}{"☆".repeat(3 - task.difficulty)}
              </span>
            </button>)}
          </nav>

          <div className="kit-contest-task-panel">
            {taskLoading && <p role="status" className="p-6 text-muted">Загружаем задачу…</p>}
            {!taskLoading && taskError && <Alert title="Не удалось загрузить задачу" tone="danger">
              <p>{taskError}</p>
              <Button className="mt-4" variant="secondary" onClick={() => setTaskAttempt((value) => value + 1)}>Повторить</Button>
            </Alert>}
            {!taskLoading && !taskError && activeTask && activeOutline && <>
              <header className="kit-contest-task-head">
                <h3>Задача {activeOutline.position}</h3>
                <span className="kit-contest-hint">{activeOutline.lessonName} · {contestTaskTypeLabel(activeOutline.taskType)}</span>
              </header>
              <div className={`kit-contest-task-grid ${canSolve ? "" : "is-viewer"}`}>
                <section className="kit-task-statement" aria-label="Условие задачи">
                  <header className="flex items-center justify-between gap-4 border-b border-line p-5">
                    <h4 className="text-xl">Условие задачи</h4>
                    <span className="kit-contest-stars" aria-label={`Сложность ${activeOutline.difficulty} из 3`}>
                      {"★".repeat(activeOutline.difficulty)}{"☆".repeat(3 - activeOutline.difficulty)}
                    </span>
                  </header>
                  <div className="grid gap-6 p-5">
                    <SafeMarkdown markdown={activeTask.statementMd || "Условие задачи пока пусто."} />
                    {juryNotParticipating && <p className="kit-contest-jury-note" role="note">
                      Жюри не участвует — отправка решений недоступна.
                    </p>}
                  </div>
                </section>
                {canSolve && <div className="min-w-0">
                  {activeTask.taskType === "CODE"
                    ? <CodeLessonWorkspace
                      key={`${contest.id}:${activePosition}:${activeTask.id}:${activeTask.testSetVersion ?? 1}`}
                      task={activeTask}
                      selectedLanguage={null}
                      contestId={contest.id}
                      contestPosition={activePosition ?? activeOutline.position}
                      onAccepted={refreshLeaderboard}
                    />
                    : <InstantAnswerWorkspace
                      key={`${contest.id}:${activePosition}:${activeTask.id}`}
                      task={activeTask}
                      contestId={contest.id}
                      contestPosition={activePosition ?? activeOutline.position}
                      onAccepted={refreshLeaderboard}
                    />}
                </div>}
              </div>
            </>}
            {!taskLoading && !taskError && !activeTask && tasks.length > 0
              && <p className="p-6 text-muted">Выберите задачу.</p>}
          </div>
        </>}
    </section>}

    {started && contest.isCreator && contest.jurySeesSubmissions
      && <ContestSubmissions key={`submissions:${contest.id}`} contestId={contest.id} refreshKey={leaderboardRefresh} />}

    {started && <ContestLeaderboard key={contest.id} contestId={contest.id} refreshKey={leaderboardRefresh} />}
  </main><SiteFooter /></div>;
}
