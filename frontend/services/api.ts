import type {
  AdminBanResultDto,
  AdminCourseCreatePayload,
  AdminCourseDto,
  AdminLessonCreatePayload,
  AdminLessonDto,
  AdminModuleCreatePayload,
  AdminModuleDto,
  AdminTaskCreatePayload,
  AdminTaskDto,
  AdminUserAchievementsDto,
  AdminUserSearchDto,
  AchievementsDto,
  BanUserPayload,
  AuthErrorCode,
  AuthResponseDto,
  AuthUserDto,
  AnswerPayload,
  CartResponseDto,
  ContestCreatePayload,
  ContestDto,
  ContestLeaderboardDto,
  ContestSubmissionDto,
  CourseAccessResponseDto,
  CourseCatalogBackendDto,
  CourseLearningViewDto,
  CourseStructureResponseDto,
  MyCourseProgressDto,
  LeaderboardDto,
  RatingSummaryDto,
  FriendUserDto,
  FriendRequestsDto,
  UserProfileDto,
  UserActivityDto,
  DailySubmissionsDto,
  CourseDto,
  LessonLearnResponseDto,
  LessonLearningViewDto,
  LessonTaskOutlineDto,
  LoginUserPayload,
  PaymentMethodDto,
  RegisterUserPayload,
  SubmissionCreatePayload,
  SubmissionCreatedResponseDto,
  SubmissionResponseDto,
  SubmissionHistoryPageDto,
  SubmissionHistoryDetailDto,
  TelegramAuthPayload
} from "@/types";
import { parseAchievements } from "./achievements";
import {
  normalizeAdminBanReason,
  parseAdminBanResult,
  parseAdminUserAchievements,
  parseAdminUserSearch
} from "./adminUsers";
import { parseLeaderboard, parseRatingSummary } from "./rating";
import {
  parseContest,
  parseContestCreatePayload,
  parseContestLeaderboard,
  parseContestList,
  parseContestSubmissions
} from "./contests";
import { groupCourseModules } from "./courseLevels";

const API_BASE_URL = (
  typeof window === "undefined"
    ? process.env.BACKEND_INTERNAL_URL ??
      (process.env.NODE_ENV === "production"
        ? "https://api.qlcode.me"
        : "http://127.0.0.1:8080")
    : ""
).replace(/\/$/, "");

const AUTH_TOKEN_STORAGE_KEY = "qlc:auth-token";
const AUTH_USER_STORAGE_KEY = "qlc:auth-user";
const LAST_ACCOUNT_STORAGE_KEY = "qlc:last-account";
const AUTH_CHANGE_EVENT = "qlc-auth-change";

type ApiRequestOptions = RequestInit & {
  auth?: boolean;
};

export class AuthClientError extends Error {
  code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "AuthClientError";
  }
}

export class ApiClientError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiClientError";
  }
}

// Дефолтная картинка нужна, потому что backend CourseDTO пока не содержит imageUrl.
const DEFAULT_COURSE_IMAGE_URL =
  "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=900&q=80";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getStringField(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" ? value : undefined;
}

async function readErrorMessage(response: Response): Promise<string> {
  // Backend может вернуть JSON ErrorDTO, стандартную Spring-ошибку или plain text.
  const text = await response.text();

  if (!text) {
    return `Backend error ${response.status} ${response.statusText}`;
  }

  try {
    const parsed: unknown = JSON.parse(text);

    if (isRecord(parsed)) {
      return (
        getStringField(parsed, "message") ??
        getStringField(parsed, "error") ??
        getStringField(parsed, "detail") ??
        text
      );
    }
  } catch {
  }

  return text;
}

async function apiFetch(
  path: string,
  options: ApiRequestOptions = {}
): Promise<Response> {
  const { auth = false, ...requestOptions } = options;
  const method = (requestOptions.method ?? "GET").toUpperCase();
  const headers = new Headers(requestOptions.headers);

  if (requestOptions.body !== undefined && !(requestOptions.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    const token = getAuthToken();

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestOptions,
    ...(auth || method !== "GET" ? { cache: "no-store" as const } : {}),
    headers
  });

  if (!response.ok) {
    // Истекший JWT нельзя оставлять в localStorage: иначе защищённые формы
    // продолжают отправлять его и показывают ошибки до ручного перелогина.
    if (auth && response.status === 401) {
      clearAuthToken();
      throw new AuthClientError("unauthorized", "Сессия истекла. Войдите снова.");
    }

    throw new ApiClientError(response.status, await readErrorMessage(response));
  }

  return response;
}

async function apiRequest<TResponse>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<TResponse> {
  const canRetry = (options.method ?? "GET").toUpperCase() === "GET";
  for (let attempt = 0; ; attempt++) {
    const response = await apiFetch(path, attempt === 0 ? options : { ...options, cache: "no-store" });
    try {
      return (await response.json()) as TResponse;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      // A cached empty/truncated response must not trap the page until a restart.
      // Only repeat reads: a mutation may already have succeeded on the server.
      if (canRetry && attempt === 0) {
        options.signal?.throwIfAborted();
        continue;
      }
      throw new Error("Сервер вернул неполный или некорректный ответ.");
    }
  }
}

// Приводит backend BigDecimal/number к безопасной сумме для карточки.
function normalizeMoneyAmount(value: number | string | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

// Форматирует рублевую цену для UI-карточки.
function formatRubPrice(value: number | string | null | undefined) {
  const amount = normalizeMoneyAmount(value);

  return {
    amount,
    currency: "RUB" as const,
    formatted: new Intl.NumberFormat("ru-RU", {
      currency: "RUB",
      maximumFractionDigits: 0,
      style: "currency"
    }).format(amount)
  };
}

// Достает backend ID из fallback slug вида course-{id}.
export function parseCourseIdFromSlug(slug: string): number | null {
  const match = /^course-(\d+)$/.exec(slug);

  if (!match) {
    return null;
  }

  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Проверяет, доступен ли browser localStorage.
function canUseLocalStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

// Уведомляет клиентские компоненты, что auth state изменился.
function emitAuthChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

// Сохраняет auth session в localStorage.
function setAuthSession(response: AuthResponseDto) {
  setAuthToken(response.accessToken);

  if (canUseLocalStorage()) {
    window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(response.user));
    window.localStorage.setItem(LAST_ACCOUNT_STORAGE_KEY, response.user.username);
  }

  emitAuthChange();
}

// Маппит backend CourseDTO в frontend CourseDto, который ожидает главная витрина.
export function formatRussianCountWord(count: number, forms: [string, string, string]) {
  const remainder100 = Math.abs(count) % 100;
  const remainder10 = Math.abs(count) % 10;

  if (remainder100 >= 11 && remainder100 <= 14) {
    return forms[2];
  }

  if (remainder10 === 1) {
    return forms[0];
  }

  if (remainder10 >= 2 && remainder10 <= 4) {
    return forms[1];
  }

  return forms[2];
}

export function formatLessonsLabel(lessonsCount: number) {
  return `${lessonsCount} ${formatRussianCountWord(lessonsCount, ["урок", "урока", "уроков"])}`;
}

function mapAdminCourseToCatalogCourse(course: AdminCourseDto, lessonsCount = 0): CourseDto {
  const price = formatRubPrice(course.price);
  const oldPrice = formatRubPrice(price.amount > 0 ? price.amount * 2 : null);

  return {
    slug: `course-${course.id}`,
    title: course.name,
    description: course.description || "Описание курса скоро появится.",
    imageUrl: DEFAULT_COURSE_IMAGE_URL,
    badge: "course",
    multilingual: course.multilingual ?? false,
    lessonsCount,
    lessonsLabel: formatLessonsLabel(lessonsCount),
    price,
    oldPrice,
    access: price.amount > 0 ? "locked" : "open"
  };
}

const paymentMethodsMock: PaymentMethodDto[] = [
  {
    id: "stars",
    title: "Telegram Stars",
    description: "Оплата цифрового курса внутри Telegram.",
    tag: "primary",
    enabled: true
  },
  {
    id: "crypto",
    title: "Криптовалюта",
    description: "Скоро появится.",
    tag: "soon",
    enabled: false
  }
];

// Возвращает имя события, на которое могут подписаться client-компоненты.
export function getAuthChangeEventName() {
  return AUTH_CHANGE_EVENT;
}

// Cached user summaries and drafts do not change the session. null means storage.clear().
export function isAuthStorageKey(key: string | null): boolean {
  return key === null || key === AUTH_TOKEN_STORAGE_KEY;
}

// Возвращает текущий access token из localStorage.
export function getAuthToken(): string | null {
  if (!canUseLocalStorage()) {
    return null;
  }

  return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

// Сохраняет access token в localStorage.
export function setAuthToken(token: string) {
  if (canUseLocalStorage()) {
    window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  }
}

// Удаляет access token и user summary.
export function clearAuthToken() {
  if (canUseLocalStorage()) {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
  }

  emitAuthChange();
}

export function getLastAccountUsername(): string | null {
  if (!canUseLocalStorage()) {
    return null;
  }

  const username = window.localStorage.getItem(LAST_ACCOUNT_STORAGE_KEY)?.trim();
  return username || null;
}

// Возвращает сохраненное в localStorage краткое summary пользователя.
// Используется для синхронной инициализации UI перед фоновой проверкой токена.
export function getStoredUser(): AuthUserDto | null {
  if (!canUseLocalStorage() || !getAuthToken()) {
    return null;
  }

  const raw = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as AuthUserDto;
  } catch {
    return null;
  }
}

// Регистрирует пользователя через backend AuthController и сохраняет реальный JWT.
export async function registerUser(payload: RegisterUserPayload): Promise<AuthResponseDto> {
  const response = await apiRequest<AuthResponseDto>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      username: payload.username.trim()
    })
  });

  setAuthSession(response);
  return response;
}

// Выполняет login через backend AuthController и сохраняет реальный JWT.
export async function loginUser(payload: LoginUserPayload): Promise<AuthResponseDto> {
  const response = await apiRequest<AuthResponseDto>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      password: payload.password,
      username: payload.username.trim()
    })
  });

  setAuthSession(response);
  return response;
}

export async function loginWithTelegram(payload: TelegramAuthPayload): Promise<AuthResponseDto> {
  const response = await apiRequest<AuthResponseDto>("/api/auth/telegram", {
    method: "POST",
    body: JSON.stringify(payload)
  });

  setAuthSession(response);
  return response;
}

export async function requestEmailVerification(email: string): Promise<void> {
  await apiFetch("/api/auth/email-verification/request", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() })
  });
}

export async function confirmEmailVerification(token: string): Promise<void> {
  await apiFetch("/api/auth/email-verification/confirm", {
    method: "POST",
    body: JSON.stringify({ token })
  });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  await apiFetch("/api/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() })
  });
}

export async function confirmPasswordReset(token: string, password: string): Promise<void> {
  await apiFetch("/api/auth/password-reset/confirm", {
    method: "POST",
    body: JSON.stringify({ token, password })
  });
  clearAuthToken();
}

// Возвращает текущего пользователя через GET /api/auth/me с реальным JWT.
export async function getCurrentUser(): Promise<AuthUserDto | null> {
  if (!getAuthToken()) {
    return null;
  }

  try {
    return await apiRequest<AuthUserDto>("/api/auth/me", { auth: true });
  } catch (error) {
    // При 401 apiRequest уже очистил сессию и разослал событие AuthProvider.
    if (error instanceof AuthClientError) {
      return null;
    }

    // Временная ошибка сети не должна разлогинивать пользователя.
    return getStoredUser();
  }
}

export async function getMyAvatar(): Promise<Blob | null> {
  try {
    const response = await apiFetch("/api/users/me/avatar", { auth: true });
    return await response.blob();
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function uploadMyAvatar(file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  await apiFetch("/api/users/me/avatar", { auth: true, method: "PUT", body: form });
}

export async function deleteMyAvatar(): Promise<void> {
  await apiFetch("/api/users/me/avatar", { auth: true, method: "DELETE" });
}

// Optional bearer is intentional: public profiles work for guests, private ones only for the owner.
export async function getPublicProfile(username: string, signal?: AbortSignal): Promise<UserProfileDto> {
  return apiRequest<UserProfileDto>(`/api/users/profiles/${encodeURIComponent(username)}`, { auth: true, signal });
}

export async function getUserActivity(username: string, signal?: AbortSignal): Promise<UserActivityDto> {
  return apiRequest<UserActivityDto>(`/api/users/profiles/${encodeURIComponent(username)}/activity`, { auth: true, signal });
}

export async function getMyDailySubmissions(date: string, page = 0, signal?: AbortSignal): Promise<DailySubmissionsDto> {
  return apiRequest(`/api/users/me/activity?date=${encodeURIComponent(date)}&page=${page}`, { auth: true, signal });
}

export async function getUserFriends(username: string, signal?: AbortSignal): Promise<FriendUserDto[]> {
  return apiRequest<FriendUserDto[]>(`/api/users/profiles/${encodeURIComponent(username)}/friends`, { auth: true, signal });
}

export function publicAvatarUrl(username: string): string {
  return `${API_BASE_URL}/api/users/profiles/${encodeURIComponent(username)}/avatar`;
}

export async function getUserAvatar(username: string, signal?: AbortSignal): Promise<Blob | null> {
  try {
    const response = await apiFetch(`/api/users/profiles/${encodeURIComponent(username)}/avatar`, { auth: true, signal });
    return response.blob();
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) return null;
    throw error;
  }
}

export async function updateProfilePrivacy(privateProfile: boolean): Promise<{ privateProfile: boolean }> {
  return apiRequest("/api/users/me/privacy", { auth: true, method: "PUT", body: JSON.stringify({ privateProfile }) });
}

export async function updateProfileArtText(userId: number, profileArtText: string | null): Promise<{ profileArtText: string | null }> {
  return apiRequest("/api/users/me/profile-art-text", { auth: true, method: "PUT", body: JSON.stringify({ userId, profileArtText }) });
}

export async function searchUsers(query: string, signal?: AbortSignal): Promise<FriendUserDto[]> {
  return apiRequest(`/api/users/search?q=${encodeURIComponent(query.trim())}`, { auth: true, signal });
}

export async function getMyFriends(signal?: AbortSignal): Promise<FriendUserDto[]> {
  return apiRequest("/api/friends", { auth: true, signal });
}

export async function getFriendRequests(signal?: AbortSignal): Promise<FriendRequestsDto> {
  return apiRequest("/api/friends/requests", { auth: true, signal });
}

export async function sendFriendRequest(userId: number): Promise<void> {
  await apiFetch(`/api/friends/requests/${userId}`, { auth: true, method: "POST" });
}

export async function acceptFriendRequest(userId: number): Promise<void> {
  await apiFetch(`/api/friends/requests/${userId}/accept`, { auth: true, method: "PUT" });
}

export async function dismissFriendRequest(userId: number): Promise<void> {
  await apiFetch(`/api/friends/requests/${userId}`, { auth: true, method: "DELETE" });
}

export async function removeFriend(userId: number): Promise<void> {
  await apiFetch(`/api/friends/${userId}`, { auth: true, method: "DELETE" });
}

// Выполняет logout на фронте.
export function logoutUser() {
  clearAuthToken();
}

// Возвращает каталог курсов для главной и checkout-страницы.
export async function getCourseCatalog(): Promise<CourseDto[]> {
  const courses = await apiRequest<CourseCatalogBackendDto[]>("/api/catalog/courses");
  return courses.map((course) => mapAdminCourseToCatalogCourse(course, course.lessonsCount));
}

// Собирает страницу курса: сам курс, модули, уроки и первый доступный урок.
export async function getCourseLearningView(slug: string): Promise<CourseLearningViewDto | null> {
  const courseId = parseCourseIdFromSlug(slug);

  if (courseId === null) {
    return null;
  }

  let structure: CourseStructureResponseDto;

  try {
    structure = await apiRequest<CourseStructureResponseDto>(`/api/catalog/courses/${courseId}`);
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) {
      return null;
    }

    throw error;
  }

  const modulesWithLessons = groupCourseModules(structure.modules).flatMap(group => group.modules);
  // Главная CTA открывает только опубликованный урок, содержимое которого backend не скрывает.
  const firstLesson =
    modulesWithLessons.flatMap((item) => item.lessons).find((lesson) => lesson.published) ?? null;

  return {
    course: structure.course,
    catalogCourse: mapAdminCourseToCatalogCourse(
      structure.course,
      modulesWithLessons.flatMap((item) => item.lessons).filter((lesson) => lesson.published).length
    ),
    modules: modulesWithLessons,
    firstLesson
  };
}

// Возвращает урок с задачами только для купившего курс пользователя.
export async function getLessonForUser(id: number, signal?: AbortSignal): Promise<LessonLearnResponseDto> {
  return apiRequest<LessonLearnResponseDto>(`/api/lessons/${id}/learn`, { auth: true, signal });
}

// Проверяет, купил ли текущий пользователь выбранный курс.
export async function getCourseAccess(courseId: number): Promise<boolean> {
  const response = await apiRequest<CourseAccessResponseDto>(`/api/courses/${courseId}/access`, {
    auth: true
  });
  return response.access;
}

// Собирает страницу урока: урок, родительский модуль/курс и задачи урока.
export async function getLessonLearningView(id: number): Promise<LessonLearningViewDto | null> {
  const { course, module, lesson, tasks, acceptedTaskIds, hasAccess } = await getLessonForUser(id);

  return {
    course,
    lesson,
    module,
    primaryTask: tasks[0] ?? null,
    acceptedTaskIds: acceptedTaskIds ?? [],
    hasAccess,
    tasks
  };
}

// Возвращает доступные способы оплаты для checkout.
export async function getPaymentMethods(): Promise<PaymentMethodDto[]> {
  // TODO: Интегрировать с бэком, когда появится эндпоинт GET /api/payments/methods.
  return paymentMethodsMock;
}

// Загружает список курсов из текущего backend CourseController.
export async function getAdminCourses(): Promise<AdminCourseDto[]> {
  return apiRequest<AdminCourseDto[]>("/api/courses");
}

// Создает курс через POST /api/courses.
export async function createAdminCourse(
  payload: AdminCourseCreatePayload
): Promise<AdminCourseDto> {
  return apiRequest<AdminCourseDto>("/api/courses", {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload)
  });
}

// Обновляет выбранный курс через текущий PUT CourseController.
export async function updateAdminCourse(
  id: number,
  payload: AdminCourseCreatePayload
): Promise<AdminCourseDto> {
  return apiRequest<AdminCourseDto>(`/api/courses/${id}`, {
    auth: true,
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

// Загружает модули только для выбранного курса.
export async function getAdminModules(courseId: number): Promise<AdminModuleDto[]> {
  return apiRequest<AdminModuleDto[]>(`/api/courses/${courseId}/modules`);
}

// Создает модуль внутри выбранного курса.
export async function createAdminModule(
  courseId: number,
  payload: AdminModuleCreatePayload
): Promise<AdminModuleDto> {
  return apiRequest<AdminModuleDto>(`/api/courses/${courseId}/modules`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload)
  });
}

// Обновляет выбранный модуль через текущий PUT CourseController.
export async function updateAdminModule(
  id: number,
  payload: AdminModuleCreatePayload
): Promise<AdminModuleDto> {
  return apiRequest<AdminModuleDto>(`/api/modules/${id}`, {
    auth: true,
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

// Загружает уроки только для выбранного модуля.
export async function getAdminLessons(moduleId: number, signal?: AbortSignal): Promise<AdminLessonDto[]> {
  return apiRequest<AdminLessonDto[]>(`/api/modules/${moduleId}/lessons`, { signal });
}

// Загружает один урок для админки (полные данные независимо от доступа).
export async function getAdminLessonById(id: number): Promise<AdminLessonDto> {
  return apiRequest<AdminLessonDto>(`/api/admin/lessons/${id}`, { auth: true });
}

// Создает урок внутри выбранного модуля.
export async function createAdminLesson(
  moduleId: number,
  payload: AdminLessonCreatePayload
): Promise<AdminLessonDto> {
  return apiRequest<AdminLessonDto>(`/api/modules/${moduleId}/lessons`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload)
  });
}

// Обновляет выбранный урок через текущий PUT CourseController.
export async function updateAdminLesson(
  id: number,
  payload: AdminLessonCreatePayload
): Promise<AdminLessonDto> {
  return apiRequest<AdminLessonDto>(`/api/lessons/${id}`, {
    auth: true,
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

// Загружает задачи только для выбранного урока.
export async function getAdminTasks(lessonId: number): Promise<AdminTaskDto[]> {
  return apiRequest<AdminTaskDto[]>(`/api/lessons/${lessonId}/tasks`, { auth: true });
}

export async function getLessonTaskOutlines(lessonId: number): Promise<LessonTaskOutlineDto[]> {
  return apiRequest<LessonTaskOutlineDto[]>(`/api/lessons/${lessonId}/task-outline`);
}

// Создает задачу внутри выбранного урока.
export async function createAdminTask(
  lessonId: number,
  payload: AdminTaskCreatePayload
): Promise<AdminTaskDto> {
  return apiRequest<AdminTaskDto>(`/api/lessons/${lessonId}/tasks`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload)
  });
}

// Обновляет все DTO-поля выбранной задачи через текущий PUT CourseController.
export async function updateAdminTask(
  id: number,
  payload: AdminTaskCreatePayload
): Promise<AdminTaskDto> {
  return apiRequest<AdminTaskDto>(`/api/tasks/${id}`, {
    auth: true,
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

// Создает submission для задачи через текущий backend SubmissionController.
export async function createSubmission(
  taskId: number,
  payload: SubmissionCreatePayload,
  signal?: AbortSignal
): Promise<SubmissionCreatedResponseDto> {
  if (!getAuthToken()) {
    throw new AuthClientError("missing_token", "Чтобы отправить решение, войдите в аккаунт.");
  }

  return apiRequest<SubmissionCreatedResponseDto>(`/api/tasks/${taskId}/submissions`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload),
    signal
  });
}

// Загружает состояние submission для polling.
export async function getSubmission(
  id: string,
  signal?: AbortSignal
): Promise<SubmissionResponseDto> {
  return apiRequest<SubmissionResponseDto>(`/api/submissions/${id}`, {
    auth: true,
    signal
  });
}

export async function createCodeRun(taskId: number, payload: {
  language: import("@/types").SubmissionLanguage; sourceCode: string; tests: import("./codeRuns").RunTest[];
}, signal?: AbortSignal): Promise<import("./codeRuns").CodeRunResult> {
  return apiRequest(`/api/tasks/${taskId}/runs`, { auth: true, method: "POST", body: JSON.stringify(payload), signal });
}

export async function getCodeRun(id: string, signal?: AbortSignal): Promise<import("./codeRuns").CodeRunResult> {
  return apiRequest(`/api/runs/${encodeURIComponent(id)}`, { auth: true, signal });
}

export async function getSubmissionHistory(taskId: number, page = 0, signal?: AbortSignal): Promise<SubmissionHistoryPageDto> {
  return apiRequest<SubmissionHistoryPageDto>(`/api/tasks/${taskId}/submissions?page=${page}`, { auth: true, signal });
}

export async function getSubmissionHistoryDetail(taskId: number, id: string, signal?: AbortSignal): Promise<SubmissionHistoryDetailDto> {
  return apiRequest<SubmissionHistoryDetailDto>(`/api/tasks/${taskId}/submissions/${encodeURIComponent(id)}`, { auth: true, signal });
}

function notifyCartUpdated() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("qlc:cart-updated"));
}

// Добавляет курс в корзину текущего пользователя.
export async function addCourseToCart(courseId: number): Promise<CartResponseDto> {
  const cart = await apiRequest<CartResponseDto>("/api/cart/items", {
    auth: true,
    method: "POST",
    body: JSON.stringify({ courseId })
  });
  notifyCartUpdated();
  return cart;
}

// Возвращает содержимое корзины текущего пользователя.
export async function getCart(): Promise<CartResponseDto> {
  return apiRequest<CartResponseDto>("/api/cart", { auth: true });
}

// Выполняет mock-оплату содержимого корзины и открывает доступ к курсам.
export async function purchaseCart(): Promise<AdminCourseDto[]> {
  const courses = await apiRequest<AdminCourseDto[]>("/api/purchase/checkout", {
    auth: true,
    method: "POST"
  });
  notifyCartUpdated();
  return courses;
}

// Возвращает все купленные курсы, модули, уроки и реальный прогресс текущего ученика.
export async function getMyLearningCourses(): Promise<MyCourseProgressDto[]> {
  await learningPositionWrite.catch(() => undefined);
  return apiRequest<MyCourseProgressDto[]>("/api/users/me/learning-courses", { auth: true });
}

export async function getMyRating(signal?: AbortSignal): Promise<RatingSummaryDto> {
  return parseRatingSummary(await apiRequest<unknown>("/api/users/me/rating", { auth: true, signal }));
}

export async function getLeaderboard(signal?: AbortSignal): Promise<LeaderboardDto> {
  return parseLeaderboard(await apiRequest<unknown>("/api/leaderboard", { auth: true, signal }));
}

export async function getMyAchievements(signal?: AbortSignal): Promise<AchievementsDto> {
  return parseAchievements(await apiRequest<unknown>("/api/users/me/achievements", { auth: true, signal, cache: "no-store" }));
}

export async function getUserAchievements(username: string, signal?: AbortSignal): Promise<AchievementsDto> {
  return parseAchievements(await apiRequest<unknown>(
    `/api/users/profiles/${encodeURIComponent(username)}/achievements`,
    { auth: true, signal, cache: "no-store" }
  ));
}

// --- Админский раздел пользователей ---

function adminUserIdPath(id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Некорректный идентификатор пользователя.");
  }
  return String(id);
}

export async function searchAdminUsers(query: string, signal?: AbortSignal): Promise<AdminUserSearchDto[]> {
  return parseAdminUserSearch(await apiRequest<unknown>(
    `/api/admin/users/search?q=${encodeURIComponent(query.trim())}`,
    { auth: true, signal, cache: "no-store" }
  ));
}

export async function getAdminUserAchievements(id: number, signal?: AbortSignal): Promise<AdminUserAchievementsDto> {
  return parseAdminUserAchievements(await apiRequest<unknown>(
    `/api/admin/users/${adminUserIdPath(id)}/achievements`,
    { auth: true, signal, cache: "no-store" }
  ));
}

export async function setAdminUserAchievement(
  id: number,
  code: string,
  granted: boolean | null
): Promise<AdminUserAchievementsDto> {
  if (typeof code !== "string" || !code.trim()) {
    throw new Error("Некорректный код достижения.");
  }
  if (granted !== null && typeof granted !== "boolean") {
    throw new Error("Некорректное значение достижения.");
  }
  return parseAdminUserAchievements(await apiRequest<unknown>(
    `/api/admin/users/${adminUserIdPath(id)}/achievements/${encodeURIComponent(code)}`,
    {
      auth: true,
      method: "PUT",
      body: JSON.stringify({ granted }),
      cache: "no-store"
    }
  ));
}

export async function setAdminUserBanned(
  id: number,
  banned: boolean,
  reason?: string
): Promise<AdminBanResultDto> {
  if (typeof banned !== "boolean") {
    throw new Error("Некорректное значение блокировки.");
  }
  const payload: BanUserPayload = { banned };
  const normalizedReason = typeof reason === "string" ? normalizeAdminBanReason(reason) : null;
  if (normalizedReason !== null) payload.reason = normalizedReason;
  return parseAdminBanResult(await apiRequest<unknown>(
    `/api/admin/users/${adminUserIdPath(id)}/ban`,
    {
      auth: true,
      method: "PUT",
      body: JSON.stringify(payload),
      cache: "no-store"
    }
  ));
}

// Serialize position writes so fast task switching cannot restore an older task.
let learningPositionWrite: Promise<unknown> = Promise.resolve();

export function rememberLearningTask(taskId: number): Promise<void> {
  const token = getAuthToken();
  const write = learningPositionWrite.catch(() => undefined).then(async () => {
    if (!token || getAuthToken() !== token) return;
    await apiRequest<{ taskId: number }>(`/api/users/me/learning-position/tasks/${taskId}`, {
      auth: true,
      method: "PUT"
    });
    window.dispatchEvent(new Event("qlc:learning-updated"));
  });
  learningPositionWrite = write;
  return write;
}

export async function submitAnswer(
  taskId: number,
  payload: import("@/types").AnswerPayload,
  signal?: AbortSignal
): Promise<SubmissionResponseDto> {
  return apiRequest<SubmissionResponseDto>(`/api/tasks/${taskId}/answers`, {
    method: "POST", auth: true, body: JSON.stringify(payload), signal
  });
}

export async function getCourseLanguage(courseId: number): Promise<import("@/types").CourseLanguageSettingsDto> {
  return apiRequest(`/api/courses/${courseId}/language`, { auth: true, cache: "no-store" });
}

export async function selectCourseLanguage(courseId: number, selectedLanguage: import("@/types").SubmissionLanguage): Promise<import("@/types").CourseLanguageSettingsDto> {
  return apiRequest(`/api/courses/${courseId}/language`, {
    method: "PUT", auth: true, body: JSON.stringify({ selectedLanguage })
  });
}

export async function getLessonTheory(id: number): Promise<{ contentMd: string | null; language: import("@/types").SubmissionLanguage | null; fallback: boolean }> {
  return apiRequest(`/api/lessons/${id}/theory`, { auth: true, cache: "no-store" });
}

// --- Приватные ICPC-контесты ---

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export async function getMyContests(signal?: AbortSignal): Promise<ContestDto[]> {
  return parseContestList(await apiRequest<unknown>("/api/contests", { auth: true, signal, cache: "no-store" }));
}

export async function getContest(id: number, signal?: AbortSignal): Promise<ContestDto> {
  return parseContest(await apiRequest<unknown>(`/api/contests/${id}`, { auth: true, signal, cache: "no-store" }));
}

export async function joinContest(token: string, signal?: AbortSignal): Promise<ContestDto> {
  return parseContest(await apiRequest<unknown>(`/api/contests/join/${encodeURIComponent(token)}`, {
    auth: true,
    method: "POST",
    signal,
    cache: "no-store"
  }));
}

export async function createContest(payload: ContestCreatePayload): Promise<ContestDto> {
  const validated = parseContestCreatePayload(payload);
  return parseContest(await apiRequest<unknown>("/api/contests", {
    auth: true,
    method: "POST",
    body: JSON.stringify(validated),
    cache: "no-store"
  }));
}

export async function getContestTask(id: number, position: number, signal?: AbortSignal): Promise<import("@/types").LearnerTaskDto> {
  return apiRequest<import("@/types").LearnerTaskDto>(`/api/contests/${id}/tasks/${position}`, {
    auth: true,
    signal,
    cache: "no-store"
  });
}

export async function createContestSubmission(
  id: number,
  position: number,
  payload: SubmissionCreatePayload,
  signal?: AbortSignal
): Promise<SubmissionCreatedResponseDto> {
  if (!getAuthToken()) {
    throw new AuthClientError("missing_token", "Чтобы отправить решение, войдите в аккаунт.");
  }

  return apiRequest<SubmissionCreatedResponseDto>(`/api/contests/${id}/tasks/${position}/submissions`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload),
    signal,
    cache: "no-store",
    headers: { "Idempotency-Key": createIdempotencyKey() }
  });
}

export async function submitContestAnswer(
  id: number,
  position: number,
  payload: AnswerPayload,
  signal?: AbortSignal
): Promise<SubmissionResponseDto> {
  return apiRequest<SubmissionResponseDto>(`/api/contests/${id}/tasks/${position}/answers`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload),
    signal,
    cache: "no-store"
  });
}

export async function createContestCodeRun(
  id: number,
  position: number,
  payload: {
    language: import("@/types").SubmissionLanguage;
    sourceCode: string;
    tests: import("./codeRuns").RunTest[];
  },
  signal?: AbortSignal
): Promise<import("./codeRuns").CodeRunResult> {
  return apiRequest(`/api/contests/${id}/tasks/${position}/runs`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(payload),
    signal,
    cache: "no-store"
  });
}

export async function getContestLeaderboard(id: number, signal?: AbortSignal): Promise<ContestLeaderboardDto> {
  return parseContestLeaderboard(await apiRequest<unknown>(`/api/contests/${id}/leaderboard`, {
    auth: true,
    signal,
    cache: "no-store"
  }));
}

// Все посылки контеста для жюри (создателя) при jurySeesSubmissions=true.
export async function getContestSubmissions(id: number, signal?: AbortSignal): Promise<ContestSubmissionDto[]> {
  return parseContestSubmissions(await apiRequest<unknown>(`/api/contests/${id}/submissions`, {
    auth: true,
    signal,
    cache: "no-store"
  }));
}
