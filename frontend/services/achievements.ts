import type { AchievementDto, AchievementsDto } from "../types";

const ACHIEVEMENTS_ERROR = "Не удалось получить достижения.";

// Icon is a basename of a local static SVG, never a path or URL.
const ICON_PATTERN = /^Achievement-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isAchievementIcon(value: unknown): value is string {
  return typeof value === "string" && ICON_PATTERN.test(value);
}

function parseAchievement(value: unknown): AchievementDto {
  if (!isRecord(value)) throw new Error(ACHIEVEMENTS_ERROR);
  const { code, title, description, category, icon, earned } = value;
  if (!isNonEmptyString(code) || !isNonEmptyString(title) || !isNonEmptyString(description)
      || !isNonEmptyString(category) || !isAchievementIcon(icon) || typeof earned !== "boolean") {
    throw new Error(ACHIEVEMENTS_ERROR);
  }
  return { code, title, description, category, icon, earned };
}

// The server owns the achievement catalog; the browser only validates and displays it.
export function parseAchievements(value: unknown): AchievementsDto {
  if (!isRecord(value)) throw new Error(ACHIEVEMENTS_ERROR);
  const { earned, total, items } = value;
  if (!isNonNegativeInteger(total) || !isNonNegativeInteger(earned) || !Array.isArray(items)
      || earned > total || total < items.length) {
    throw new Error(ACHIEVEMENTS_ERROR);
  }
  return { earned, total, items: items.map(parseAchievement) };
}

export function achievementIconPath(icon: string): string {
  if (!isAchievementIcon(icon)) throw new Error(ACHIEVEMENTS_ERROR);
  return `/design/achievement-symbols/${icon}.svg`;
}
