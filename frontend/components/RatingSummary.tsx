"use client";

import { useEffect, useState } from "react";
import { getMyRating } from "../services/api";
import { ratingTitle } from "../services/rating";
import type { RatingSummaryDto } from "../types";

const number = new Intl.NumberFormat("ru-RU");

export function RatingSummaryView({ summary }: { summary: RatingSummaryDto }) {
  const { rating, rank, totalUsers } = summary;
  const title = ratingTitle(rating);
  return <section aria-label="Рейтинг" className="kit-rating">
    <div className="kit-rating-line">
      <span className="kit-rating-value">
        Рейтинг {number.format(rating)}
        {title && <> · <span className="kit-rating-title">{title}</span></>}
      </span>
      {rank > 0 && <span className="kit-rating-rank">Место {number.format(rank)} из {number.format(totalUsers)}</span>}
    </div>
  </section>;
}

export function RatingSummary({ userId }: { userId: number }) {
  const [summary, setSummary] = useState<RatingSummaryDto | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    setError("");
    void getMyRating(controller.signal).then(value => {
      if (!controller.signal.aborted) setSummary(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить рейтинг. Попробуйте ещё раз.");
    });
    return () => controller.abort();
  }, [userId, attempt]);

  if (summary) return <RatingSummaryView summary={summary} />;
  return <section aria-label="Рейтинг" aria-busy={!error} className="kit-rating kit-rating-pending">
    {error ? <><p role="status">{error}</p><button className="qlc-text-link" type="button"
      onClick={() => setAttempt(value => value + 1)}>Повторить загрузку →</button></>
      : <p role="status">Загружаем рейтинг…</p>}
  </section>;
}
