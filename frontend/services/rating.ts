import type { LeaderboardDto, LeaderboardEntryDto, RatingSummaryDto } from "../types";

const RATING_ERROR = "Не удалось получить рейтинг.";
const LEADERBOARD_ERROR = "Не удалось получить таблицу лидеров.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// The server owns the rating; the browser only validates and displays it.
export function parseRatingSummary(value: unknown): RatingSummaryDto {
  if (!isRecord(value)) throw new Error(RATING_ERROR);
  const { rating, rank, totalUsers } = value;
  if (!isNonNegativeInteger(rating) || !isNonNegativeInteger(rank) || !isNonNegativeInteger(totalUsers)
      || (rank > 0 && rank > totalUsers)) {
    throw new Error(RATING_ERROR);
  }
  return { rating, rank, totalUsers };
}

function parseLeaderboardEntry(value: unknown): LeaderboardEntryDto {
  if (!isRecord(value)) throw new Error(LEADERBOARD_ERROR);
  const { rank, username, rating, solvedTasks } = value;
  if (!isNonNegativeInteger(rank) || !isNonNegativeInteger(rating) || !isNonNegativeInteger(solvedTasks)
      || typeof username !== "string" || username.trim().length === 0) {
    throw new Error(LEADERBOARD_ERROR);
  }
  return { rank, username, rating, solvedTasks };
}

export function parseLeaderboard(value: unknown): LeaderboardDto {
  if (!isRecord(value) || !Array.isArray(value.entries)) throw new Error(LEADERBOARD_ERROR);
  if (value.me !== null && !isRecord(value.me)) throw new Error(LEADERBOARD_ERROR);
  return {
    entries: value.entries.map(parseLeaderboardEntry),
    me: value.me === null ? null : parseLeaderboardEntry(value.me)
  };
}

export function formatAcceptedRating(value: unknown): string {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? `Верно. +${new Intl.NumberFormat("ru-RU").format(value)} к рейтингу`
    : "Верно";
}

export interface RatingTitleBand {
  readonly min: number;
  readonly title: string;
}

// Lower bounds of each title band, in ascending order.
export const RATING_TITLES: readonly RatingTitleBand[] = [
  { min: 0, title: "Новичок" },
  { min: 200, title: "Ученик" },
  { min: 600, title: "Специалист" },
  { min: 1100, title: "Эксперт" },
  { min: 1800, title: "Кандидат в мастера" },
  { min: 2600, title: "Мастер" },
  { min: 3500, title: "Международный мастер" },
  { min: 4500, title: "Гроссмейстер" },
  { min: 5600, title: "Международный гроссмейстер" },
  { min: 7000, title: "Абсолютный гроссмейстер" }
];

export function ratingTitle(rating: number | null | undefined): string {
  if (typeof rating !== "number" || !Number.isSafeInteger(rating) || rating < 0) return "";
  for (let index = RATING_TITLES.length - 1; index >= 0; index -= 1) {
    if (rating >= RATING_TITLES[index].min) return RATING_TITLES[index].title;
  }
  return "";
}
