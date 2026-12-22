import type {
  AdminAchievementDto,
  AdminAchievementOverride,
  AdminBanResultDto,
  AdminUserAchievementsDto,
  AdminUserSearchDto
} from "../types";
import { isAchievementIcon } from "./achievements";

const USERS_ERROR = "Не удалось получить список пользователей.";
const ACHIEVEMENTS_ERROR = "Не удалось получить достижения пользователя.";
const BAN_ERROR = "Сервер вернул некорректный ответ о блокировке.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parseBanReason(value: unknown, error: string): string | null {
  if (value === null) return null;
  if (typeof value === "string" && value.trim().length > 0) return value;
  throw new Error(error);
}

function parseAdminUser(value: unknown, error: string): AdminUserSearchDto {
  if (!isRecord(value)) throw new Error(error);
  const { id, username, email, role, banned, banReason } = value;
  if (!isPositiveInteger(id) || !isNonEmptyString(username) || !isNonEmptyString(email)
      || !isNonEmptyString(role) || typeof banned !== "boolean") {
    throw new Error(error);
  }
  return {
    id,
    username,
    email,
    role,
    banned,
    banReason: parseBanReason(banReason, error)
  };
}

function parseOverride(value: unknown): AdminAchievementOverride | null {
  if (value === null || value === "granted" || value === "revoked") return value;
  throw new Error(ACHIEVEMENTS_ERROR);
}

function parseAdminAchievement(value: unknown): AdminAchievementDto {
  if (!isRecord(value)) throw new Error(ACHIEVEMENTS_ERROR);
  const { code, title, description, category, icon, earned, override } = value;
  if (!isNonEmptyString(code) || !isNonEmptyString(title) || !isNonEmptyString(description)
      || !isNonEmptyString(category) || !isAchievementIcon(icon) || typeof earned !== "boolean") {
    throw new Error(ACHIEVEMENTS_ERROR);
  }
  return {
    code,
    title,
    description,
    category,
    icon,
    earned,
    override: parseOverride(override)
  };
}

export function parseAdminUserSearch(value: unknown): AdminUserSearchDto[] {
  if (!Array.isArray(value)) throw new Error(USERS_ERROR);
  return value.map(item => parseAdminUser(item, USERS_ERROR));
}

export function parseAdminUserAchievements(value: unknown): AdminUserAchievementsDto {
  if (!isRecord(value)) throw new Error(ACHIEVEMENTS_ERROR);
  const { userId, username, items } = value;
  if (!isPositiveInteger(userId) || !isNonEmptyString(username) || !Array.isArray(items)) {
    throw new Error(ACHIEVEMENTS_ERROR);
  }
  return {
    userId,
    username,
    items: items.map(parseAdminAchievement)
  };
}

export function parseAdminBanResult(value: unknown): AdminBanResultDto {
  return parseAdminUser(value, BAN_ERROR);
}

export function adminAchievementEarnedLabel(earned: boolean): string {
  return earned ? "Получено" : "Закрыто";
}

export function adminAchievementOverrideLabel(override: AdminAchievementOverride | null): string | null {
  if (override === "granted") return "Выдано вручную";
  if (override === "revoked") return "Забрано вручную";
  return null;
}

export function adminAchievementStatusLabel(item: Pick<AdminAchievementDto, "earned" | "override">): string {
  return adminAchievementOverrideLabel(item.override) ?? adminAchievementEarnedLabel(item.earned);
}

export function adminUserRoleLabel(role: string): string {
  if (role === "ROLE_ADMIN") return "Администратор";
  if (role === "ROLE_TUTOR") return "Преподаватель";
  if (role === "STUDENT" || role === "ROLE_USER") return "Студент";
  return role;
}

export function adminBanStatusLabel(banned: boolean): string {
  return banned ? "Забанен" : "Активен";
}

export function adminBanSuccessMessage(username: string, banned: boolean): string {
  return banned
    ? `Пользователь @${username} забанен.`
    : `Пользователь @${username} разбанен.`;
}

export function adminAchievementSuccessMessage(title: string, granted: boolean | null): string {
  if (granted === true) return `Достижение «${title}» выдано вручную.`;
  if (granted === false) return `Достижение «${title}» забрано вручную.`;
  return `Ручная корректировка достижения «${title}» сброшена.`;
}

export function normalizeAdminBanReason(reason: string): string | null {
  const trimmed = reason.trim();
  return trimmed ? trimmed : null;
}

export function adminActionErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}
