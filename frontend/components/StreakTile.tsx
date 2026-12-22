"use client";

import { useEffect, useState } from "react";

import { KitIcon } from "@/components/DesignKit";
import { activityStreak } from "@/services/activity";
import { getUserActivity } from "@/services/api";

export function StreakTile({ username }: { username: string }) {
  const [streak, setStreak] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStreak(null);
    setError(false);
    void getUserActivity(username, controller.signal).then((activity) => {
      if (controller.signal.aborted) return;
      setStreak(activityStreak(activity));
    }).catch(() => {
      if (controller.signal.aborted) return;
      setError(true);
    });
    return () => controller.abort();
  }, [attempt, username]);

  const label = streak !== null
    ? `Серия дней подряд: ${streak}`
    : error
      ? "Не удалось загрузить серию дней. Нажмите, чтобы повторить"
      : "Серия дней подряд: загрузка…";
  const meta = streak !== null ? null : error ? "Ошибка · повторить" : "Загрузка…";

  return <button
    aria-busy={streak === null && !error}
    aria-label={label}
    className="kit-profile-tile kit-profile-tile-button"
    onClick={() => { if (error) setAttempt(value => value + 1); }}
    type="button"
  >
    <KitIcon className="kit-profile-tile-icon" name="clock" />
    <span className="kit-profile-tile-value">{streak === null ? "—" : streak}</span>
    {meta && <span
      className={error ? "kit-profile-tile-meta kit-profile-tile-meta-error" : "kit-profile-tile-meta"}
      role={error ? "alert" : "status"}
    >{meta}</span>}
    <span className="kit-profile-tile-caption">Дней подряд</span>
  </button>;
}
