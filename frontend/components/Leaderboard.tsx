"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLeaderboard } from "../services/api";
import { ratingTitle } from "../services/rating";
import { profileHref } from "../services/social";
import type { LeaderboardDto } from "../types";

const number = new Intl.NumberFormat("ru-RU");

export function LeaderboardView({ data }: { data: LeaderboardDto }) {
  const me = data.me;
  const inEntries = me !== null && data.entries.some(entry => entry.username === me.username);
  const extraSelf = me !== null && me.rank > 0 && !inEntries ? me : null;
  const rows = extraSelf ? [...data.entries, extraSelf] : data.entries;

  return <section aria-labelledby="leaderboard-title" className="kit-leaderboard">
    <div className="kit-leaderboard-heading"><h2 id="leaderboard-title">Таблица лидеров</h2></div>
    {me && me.rank === 0 && <p className="kit-leaderboard-note" role="status">
      {me.rating === 0
        ? "Пока нет рейтинга — решайте задачи, чтобы попасть в таблицу лидеров."
        : "Закрытый профиль не участвует в публичной таблице лидеров."}
    </p>}
    {rows.length === 0
      ? <p className="kit-leaderboard-empty">Пока нет участников рейтинга.</p>
      : <div className="kit-leaderboard-scroll">
        <table className="kit-leaderboard-table">
          <caption className="sr-only">Таблица лидеров</caption>
          <thead>
            <tr>
              <th scope="col">Место</th>
              <th scope="col">Пользователь</th>
              <th scope="col">Ранг</th>
              <th scope="col" className="kit-leaderboard-num">Рейтинг</th>
              <th scope="col" className="kit-leaderboard-num">Решено задач</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((entry, index) => {
              const self = me !== null && entry.username === me.username;
              return <tr key={`${entry.rank}:${entry.username}:${index}`} className={self ? "is-self" : undefined}
                aria-current={self ? "true" : undefined}>
                <td>{number.format(entry.rank)}</td>
                <td className="kit-leaderboard-user">
                  <Link href={profileHref(entry.username)}>@{entry.username}</Link>
                  {self && <span className="kit-leaderboard-you">Вы</span>}
                </td>
                <td className="kit-leaderboard-title">{ratingTitle(entry.rating)}</td>
                <td className="kit-leaderboard-num">{number.format(entry.rating)}</td>
                <td className="kit-leaderboard-num">{number.format(entry.solvedTasks)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
  </section>;
}

export function Leaderboard() {
  const [data, setData] = useState<LeaderboardDto | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    void getLeaderboard(controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить таблицу лидеров. Попробуйте ещё раз.");
    });
    return () => controller.abort();
  }, [attempt]);

  if (data) return <LeaderboardView data={data} />;
  return <section aria-label="Таблица лидеров" aria-busy={!error} className="kit-leaderboard kit-leaderboard-pending">
    {error ? <><p role="status">{error}</p><button className="qlc-text-link" type="button"
      onClick={() => setAttempt(value => value + 1)}>Повторить загрузку →</button></>
      : <p role="status">Загружаем таблицу лидеров…</p>}
  </section>;
}
