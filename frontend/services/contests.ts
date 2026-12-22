import type {
  AdminTaskType,
  ContestCreatePayload,
  ContestDto,
  ContestLeaderboardDto,
  ContestLeaderboardEntryDto,
  ContestStatus,
  ContestSubmissionDto,
  ContestTaskDto
} from "../types";

const CONTEST_ERROR = "Не удалось получить данные контеста.";
const CONTEST_LIST_ERROR = "Не удалось получить список контестов.";
const LEADERBOARD_ERROR = "Не удалось получить таблицу лидеров контеста.";
const CREATE_ERROR = "Некорректные данные для создания контеста.";
const SUBMISSIONS_ERROR = "Не удалось получить посылки контеста.";

export const CONTEST_CREATE_MIN_RATING = 1000;
export const CONTEST_MIN_TASKS = 1;
export const CONTEST_MAX_TASKS = 13;
export const CONTEST_MIN_DURATION_MINUTES = 15;
export const CONTEST_MAX_DURATION_MINUTES = 1440;
export const CONTEST_DEFAULT_DURATION_MINUTES = 120;

const STATUS_LABELS: Record<ContestStatus, string> = {
  UPCOMING: "Не начался",
  ACTIVE: "Идёт",
  ENDED: "Завершён"
};

const TASK_TYPE_LABELS: Record<AdminTaskType, string> = {
  CODE: "Код",
  TEST: "Тест",
  NUMERIC: "Число"
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isContestStatus(value: unknown): value is ContestStatus {
  return value === "UPCOMING" || value === "ACTIVE" || value === "ENDED";
}

export function isContestTaskType(value: unknown): value is AdminTaskType {
  return value === "CODE" || value === "TEST" || value === "NUMERIC";
}

function isDifficulty(value: unknown): value is 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3;
}

function isDateString(value: unknown): value is string {
  return isNonEmptyString(value) && Number.isFinite(Date.parse(value));
}

function parseContestTask(value: unknown): ContestTaskDto {
  if (!isRecord(value)) throw new Error(CONTEST_ERROR);
  const { position, taskId, taskType, difficulty, lessonName } = value;
  if (!isPositiveInteger(position) || !isPositiveInteger(taskId) || !isContestTaskType(taskType)
      || !isDifficulty(difficulty) || !isNonEmptyString(lessonName)) {
    throw new Error(CONTEST_ERROR);
  }
  return { position, taskId, taskType, difficulty, lessonName };
}

export function parseContest(value: unknown): ContestDto {
  if (!isRecord(value)) throw new Error(CONTEST_ERROR);
  const {
    id, title, descriptionMd, startAt, endAt, durationMinutes, status,
    createdByUsername, isCreator, inviteToken, participantCount,
    jurySeesSubmissions, organizerParticipates, tasks
  } = value;
  if (!isPositiveInteger(id) || !isNonEmptyString(title) || typeof descriptionMd !== "string"
      || !isDateString(startAt) || !isDateString(endAt) || !isPositiveInteger(durationMinutes)
      || !isContestStatus(status) || !isNonEmptyString(createdByUsername) || typeof isCreator !== "boolean"
      || (inviteToken !== null && !isNonEmptyString(inviteToken))
      || !isNonNegativeInteger(participantCount) || typeof jurySeesSubmissions !== "boolean"
      || typeof organizerParticipates !== "boolean" || !Array.isArray(tasks)) {
    throw new Error(CONTEST_ERROR);
  }
  const parsedTasks = tasks.map(parseContestTask);
  if (new Set(parsedTasks.map((task) => task.position)).size !== parsedTasks.length
      || new Set(parsedTasks.map((task) => task.taskId)).size !== parsedTasks.length) {
    throw new Error(CONTEST_ERROR);
  }
  return {
    id,
    title,
    descriptionMd,
    startAt,
    endAt,
    durationMinutes,
    status,
    createdByUsername,
    isCreator,
    inviteToken,
    participantCount,
    jurySeesSubmissions,
    organizerParticipates,
    tasks: parsedTasks
  };
}

export function parseContestCreatePayload(value: unknown): ContestCreatePayload {
  if (!isRecord(value)) throw new Error(CREATE_ERROR);
  const {
    title, descriptionMd, startAt, durationMinutes, taskIds,
    jurySeesSubmissions, organizerParticipates
  } = value;
  if (!isNonEmptyString(title) || title.trim().length > 150 || typeof descriptionMd !== "string"
      || !isDateString(startAt) || !isPositiveInteger(durationMinutes)
      || durationMinutes < CONTEST_MIN_DURATION_MINUTES || durationMinutes > CONTEST_MAX_DURATION_MINUTES
      || !Array.isArray(taskIds) || taskIds.length < CONTEST_MIN_TASKS || taskIds.length > CONTEST_MAX_TASKS
      || taskIds.some((id) => !isPositiveInteger(id)) || new Set(taskIds).size !== taskIds.length
      || typeof jurySeesSubmissions !== "boolean" || typeof organizerParticipates !== "boolean") {
    throw new Error(CREATE_ERROR);
  }
  return {
    title,
    descriptionMd,
    startAt,
    durationMinutes,
    taskIds: [...taskIds],
    jurySeesSubmissions,
    organizerParticipates
  };
}

export function parseContestList(value: unknown): ContestDto[] {
  if (!Array.isArray(value)) throw new Error(CONTEST_LIST_ERROR);
  try {
    return value.map(parseContest);
  } catch {
    throw new Error(CONTEST_LIST_ERROR);
  }
}

function parseLeaderboardEntry(value: unknown): ContestLeaderboardEntryDto {
  if (!isRecord(value)) throw new Error(LEADERBOARD_ERROR);
  const { rank, username, solved, penaltyMinutes } = value;
  if (!isNonNegativeInteger(rank) || !isNonEmptyString(username)
      || !isNonNegativeInteger(solved) || !isNonNegativeInteger(penaltyMinutes)) {
    throw new Error(LEADERBOARD_ERROR);
  }
  return { rank, username, solved, penaltyMinutes };
}

export function parseContestLeaderboard(value: unknown): ContestLeaderboardDto {
  if (!isRecord(value) || !Array.isArray(value.entries)) throw new Error(LEADERBOARD_ERROR);
  if (value.me !== null && !isRecord(value.me)) throw new Error(LEADERBOARD_ERROR);
  if (!isContestStatus(value.status)) throw new Error(LEADERBOARD_ERROR);
  return {
    entries: value.entries.map(parseLeaderboardEntry),
    me: value.me === null ? null : parseLeaderboardEntry(value.me),
    status: value.status
  };
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableNonNegativeNumber(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

function parseContestSubmission(value: unknown): ContestSubmissionDto {
  if (!isRecord(value)) throw new Error(SUBMISSIONS_ERROR);
  const {
    id, username, taskPosition, taskId, language, status, verdict,
    executionTime, memoryUsed, createdAt, sourceCode, submittedAnswer
  } = value;
  if (!isNonEmptyString(id) || !isNonEmptyString(username)
      || (taskPosition !== null && !isPositiveInteger(taskPosition))
      || !isPositiveInteger(taskId) || !isNullableString(language) || !isNonEmptyString(status)
      || !isNullableString(verdict) || !isNullableNonNegativeNumber(executionTime)
      || !isNullableNonNegativeNumber(memoryUsed) || !isDateString(createdAt)
      || !isNullableString(sourceCode) || !isNullableString(submittedAnswer)) {
    throw new Error(SUBMISSIONS_ERROR);
  }
  return {
    id,
    username,
    taskPosition,
    taskId,
    language,
    status,
    verdict,
    executionTime,
    memoryUsed,
    createdAt,
    sourceCode,
    submittedAnswer
  };
}

export function parseContestSubmissions(value: unknown): ContestSubmissionDto[] {
  if (!Array.isArray(value)) throw new Error(SUBMISSIONS_ERROR);
  try {
    return value.map(parseContestSubmission);
  } catch {
    throw new Error(SUBMISSIONS_ERROR);
  }
}

export function contestSubmissionTaskLabel(submission: Pick<ContestSubmissionDto, "taskPosition" | "taskId">): string {
  return submission.taskPosition !== null ? `Задача ${submission.taskPosition}` : `Задача #${submission.taskId}`;
}

const submissionDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

export function formatContestSubmissionDate(value: string): string {
  const date = parseDate(value);
  return date ? submissionDateFormatter.format(date) : "—";
}

export function contestStatusLabel(status: ContestStatus): string {
  return STATUS_LABELS[status];
}

export function contestTaskTypeLabel(type: AdminTaskType): string {
  return TASK_TYPE_LABELS[type];
}

export function canCreateContest(rating: number | null | undefined): boolean {
  return typeof rating === "number" && Number.isFinite(rating) && rating > CONTEST_CREATE_MIN_RATING;
}

export function contestJoinPath(token: string): string {
  return `/contests/join/${encodeURIComponent(token)}`;
}

export function contestJoinUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${contestJoinPath(token)}`;
}

function parseDate(value: string): Date | null {
  if (!isDateString(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
});

export function formatContestDateTime(value: string): string {
  const date = parseDate(value);
  return date ? dateTimeFormatter.format(date) : "—";
}

// Статус по локальным часам: помогает странице переключиться на старте/финише
// без перезагрузки, даже если backend-статус был получен раньше.
export function contestWindowStatus(startAt: string, endAt: string, nowMs: number = Date.now()): ContestStatus | null {
  const start = parseDate(startAt);
  const end = parseDate(endAt);
  if (!start || !end || end.getTime() < start.getTime()) return null;
  if (nowMs < start.getTime()) return "UPCOMING";
  if (nowMs >= end.getTime()) return "ENDED";
  return "ACTIVE";
}

export function formatContestCountdown(targetAt: string, nowMs: number = Date.now()): string {
  const target = parseDate(targetAt);
  if (!target) return "—";
  const totalSeconds = Math.max(0, Math.ceil((target.getTime() - nowMs) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock = [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
  return days > 0 ? `${days} д ${clock}` : clock;
}

const numberFormatter = new Intl.NumberFormat("ru-RU");

export function formatContestPenalty(minutes: unknown): string {
  if (!isNonNegativeInteger(minutes)) return "—";
  return `${numberFormatter.format(minutes)} мин`;
}

export function formatContestDuration(minutes: unknown): string {
  if (!isPositiveInteger(minutes)) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours} ч ${rest} мин`;
  if (hours > 0) return `${hours} ч`;
  return `${rest} мин`;
}

// Значение для <input type="datetime-local"> в локальном времени браузера.
export function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function defaultContestStartValue(nowMs: number = Date.now()): string {
  return toDateTimeLocalValue(new Date(nowMs + 10 * 60 * 1000));
}

export function parseDateTimeLocalValue(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (!Number.isFinite(date.getTime())
      || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day
      || date.getHours() !== hour || date.getMinutes() !== minute) {
    return null;
  }
  return date.toISOString();
}

export function contestCreateError(input: {
  title: string;
  startAtLocal: string;
  durationMinutes: number;
  taskIds: number[];
  jurySeesSubmissions?: boolean;
  organizerParticipates?: boolean;
}, nowMs: number = Date.now()): string | null {
  const title = input.title.trim();
  if (!title) return "Введите название контеста.";
  if (title.length > 150) return "Название контеста — не более 150 символов.";
  const startAt = parseDateTimeLocalValue(input.startAtLocal);
  if (!startAt) return "Укажите корректное время старта.";
  if (Date.parse(startAt) <= nowMs) return "Время старта должно быть в будущем.";
  if (!Number.isSafeInteger(input.durationMinutes)
      || input.durationMinutes < CONTEST_MIN_DURATION_MINUTES
      || input.durationMinutes > CONTEST_MAX_DURATION_MINUTES) {
    return `Длительность — от ${CONTEST_MIN_DURATION_MINUTES} до ${CONTEST_MAX_DURATION_MINUTES} минут.`;
  }
  if (input.taskIds.length < CONTEST_MIN_TASKS) return "Выберите хотя бы одну задачу.";
  if (input.taskIds.length > CONTEST_MAX_TASKS) return `Можно выбрать не более ${CONTEST_MAX_TASKS} задач.`;
  if (input.taskIds.some((id) => !isPositiveInteger(id))) return "Список задач содержит некорректный ID.";
  if (new Set(input.taskIds).size !== input.taskIds.length) return "Задачи не должны повторяться.";
  return null;
}
