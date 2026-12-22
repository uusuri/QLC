"use client";

import { useEffect, useState } from "react";
import { getMyAchievements, getUserAchievements } from "../services/api";
import { achievementIconPath } from "../services/achievements";
import type { AchievementsDto } from "../types";

const number = new Intl.NumberFormat("ru-RU");

export function AchievementsView({ data }: { data: AchievementsDto }) {
  return <section aria-labelledby="achievements-title" className="kit-achievements">
    <div className="kit-achievements-heading">
      <h2 id="achievements-title">Достижения</h2>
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
