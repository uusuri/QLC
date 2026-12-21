"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getContestLeaderboard } from "../services/api";
import { formatContestPenalty } from "../services/contests";
import { profileHref } from "../services/social";
import type { ContestLeaderboardDto } from "../types";

const number = new Intl.NumberFormat("ru-RU");

export function ContestLeaderboardView({ data }: { data: ContestLeaderboardDto }) {
  const me = data.me;
  const inEntries = me !== null && data.entries.some((entry) => entry.username === me.username);
  const extraSelf = me !== null && me.rank > 0 && !inEntries ? me : null;
  const rows = extraSelf ? [...data.entries, extraSelf] : data.entries;

  return <section aria-labelledby="contest-leaderboard-title" className="kit-leaderboard kit-contest-leaderboard">
    <div className="kit-leaderboard-heading"><h2 id="contest-leaderboard-title">Таблица лидеров</h2></div>
    {rows.length === 0
      ? <p className="kit-leaderboard-empty">Пока нет участников контеста.</p>
      : <div className="kit-leaderboard-scroll">
        <table className="kit-leaderboard-table">
          <caption className="sr-only">Таблица лидеров контеста</caption>
          <thead>
            <tr>
              <th scope="col">Место</th>
              <th scope="col">Участник</th>
              <th scope="col" className="kit-leaderboard-num">Решено</th>
              <th scope="col" className="kit-leaderboard-num">Штраф (минут)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((entry, index) => {
              const self = me !== null && entry.username === me.username;
              return <tr key={`${entry.rank}:${entry.username}:${index}`} className={self ? "is-self" : undefined}
                aria-current={self ? "true" : undefined}>
                <td>{number.format(entry.rank)}</td>
                <td className="kit-leaderboard-user">
                  {entry.username
                    ? <Link href={profileHref(entry.username)}>@{entry.username}</Link>
                    : <span>@{entry.username}</span>}
                  {self && <span className="kit-leaderboard-you">Вы</span>}
                </td>
                <td className="kit-leaderboard-num">{number.format(entry.solved)}</td>
                <td className="kit-leaderboard-num">{formatContestPenalty(entry.penaltyMinutes)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
  </section>;
}

export function ContestLeaderboard({ contestId, refreshKey = 0 }: {
  contestId: number;
  refreshKey?: number;
}) {
  const [data, setData] = useState<ContestLeaderboardDto | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void getContestLeaderboard(contestId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить таблицу лидеров контеста. Попробуйте ещё раз.");
    });
    return () => controller.abort();
  }, [attempt, contestId, refreshKey]);

  if (data && !error) return <ContestLeaderboardView data={data} />;
  return <section aria-label="Таблица лидеров контеста" aria-busy={!error}
    className="kit-leaderboard kit-contest-leaderboard kit-leaderboard-pending">
    {error ? <>
      <p role="status">{error}</p>
      <button className="qlc-text-link" type="button" onClick={() => setAttempt((value) => value + 1)}>Повторить загрузку →</button>
    </> : <p role="status">Загружаем таблицу лидеров…</p>}
  </section>;
}
