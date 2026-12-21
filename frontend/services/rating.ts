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
