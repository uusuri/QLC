"use client";

import { useEffect, useRef, useState } from "react";
import { KitIcon } from "@/components/DesignKit";
import { getMyAchievements, getUserAchievements } from "../services/api";
import { achievementIconPath } from "../services/achievements";
import type { AchievementsDto } from "../types";

const number = new Intl.NumberFormat("ru-RU");

export function achievementPercent(earned: number, total: number): number {
  return total > 0 ? Math.round((earned / total) * 100) : 0;
}

export function AchievementsView({ data, headingId = "achievements-title" }: { data: AchievementsDto; headingId?: string }) {
  return <section aria-labelledby={headingId} className="kit-achievements">
    <div className="kit-achievements-heading">
      <h2 id={headingId}>Достижения</h2>
      <p className="kit-achievements-count">
        {number.format(data.earned)} / {number.format(data.total)}
      </p>
    </div>
    {data.items.length === 0
      ? <p className="kit-achievements-empty">Пока нет достижений.</p>
      : <div className="kit-achievements-grid">
        {data.items.map(item => {
          const state = item.earned ? "Получено" : "Закрыто";
          return <article
            aria-label={`${item.title} — ${state}`}
            className={`kit-achievement-card ${item.earned ? "is-earned" : "is-locked"}`}
            key={item.code}
          >
            <img
              alt=""
              className="kit-achievement-icon"
              decoding="async"
              height={64}
              loading="lazy"
              src={achievementIconPath(item.icon)}
              width={64}
            />
            <h3 className="kit-achievement-title">{item.title}</h3>
            <p className="kit-achievement-description">{item.description}</p>
            <span className="kit-achievement-category">{item.category}</span>
          </article>;
        })}
      </div>}
  </section>;
}

export function AchievementsTile() {
  const [data, setData] = useState<AchievementsDto | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    setDialogOpen(false);
    void getMyAchievements(controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить достижения. Попробуйте ещё раз.");
    });
    return () => controller.abort();
  }, [attempt]);

  const percent = data ? achievementPercent(data.earned, data.total) : null;
  const value = percent === null ? "—%" : `${percent}%`;
  const meta = data
    ? `${data.earned} / ${data.total}`
    : error ? "Ошибка · повторить" : "Загрузка…";
  const label = data
    ? `Достижения: ${percent}%. Открыть достижения`
    : error
      ? "Не удалось загрузить достижения. Нажмите, чтобы повторить"
      : "Достижения: загрузка…";

  function activate() {
    if (data) {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      if (typeof dialog.showModal === "function") dialog.showModal();
      setDialogOpen(true);
      return;
    }
    if (error) setAttempt(count => count + 1);
  }

  function closeDialog() {
    dialogRef.current?.close();
    setDialogOpen(false);
  }

  return <>
    <button
      aria-expanded={data ? dialogOpen : undefined}
      aria-haspopup="dialog"
      aria-label={label}
      className="kit-profile-tile kit-profile-tile-button"
      onClick={activate}
      type="button"
    >
      <KitIcon className="kit-profile-tile-icon" name="check" />
      <span className="kit-profile-tile-value">{value}</span>
      <span
        className={error ? "kit-profile-tile-meta kit-profile-tile-meta-error" : "kit-profile-tile-meta"}
        role={error ? "alert" : data ? undefined : "status"}
      >{meta}</span>
      <span className="kit-profile-tile-caption">Достижения</span>
    </button>
    {data && <dialog
      aria-labelledby="achievements-dialog-title"
      className="kit-dialog kit-achievements-dialog"
      onClose={() => setDialogOpen(false)}
      ref={dialogRef}
    >
      <button
        aria-label="Закрыть достижения"
        className="kit-achievements-dialog-close"
        onClick={closeDialog}
        type="button"
      >
        <KitIcon name="close" />
      </button>
      <AchievementsView data={data} headingId="achievements-dialog-title" />
    </dialog>}
  </>;
}

export function Achievements({ username }: { username?: string }) {
  const [data, setData] = useState<AchievementsDto | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    const request = username
      ? getUserAchievements(username, controller.signal)
      : getMyAchievements(controller.signal);
    void request.then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить достижения. Попробуйте ещё раз.");
    });
    return () => controller.abort();
  }, [attempt, username]);

  if (data) return <AchievementsView data={data} />;
  return <section aria-label="Достижения" aria-busy={!error} className="kit-achievements kit-achievements-pending">
    {error ? <><p role="status">{error}</p><button className="qlc-text-link" type="button"
      onClick={() => setAttempt(value => value + 1)}>Повторить загрузку →</button></>
      : <p role="status">Загружаем достижения…</p>}
  </section>;
}
