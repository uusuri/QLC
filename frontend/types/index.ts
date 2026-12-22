// Код валюты ограничен теми валютами, которые сейчас реально показывает фронтенд.
export type CurrencyCode = "RUB";

// Статус доступа к курсу на checkout-экране.
export type CourseAccessStatus = "open" | "locked" | "pending";

// Статус курса внутри личного кабинета студента.

// Доступные способы оплаты в UI.
export type PaymentMethodId = "stars" | "crypto";

// Состояние mock-кнопки оплаты.
export type PaymentState = "idle" | "loading" | "ready" | "error";

// Роль пользователя из auth response. Backend может вернуть STUDENT или ROLE_USER.
export type AuthUserRole = "STUDENT" | "ROLE_USER" | "ROLE_ADMIN" | "ROLE_TUTOR" | string;

// Краткая информация о текущем пользователе.
export interface AuthUserDto {
  // ID пользователя из backend.
  id: number;
  // Username для отображения в навигации.
  username: string;
  // Email пользователя.
  email: string;
  // Роль пользователя.
  role: AuthUserRole;
  // Подтверждение адреса не зависит от привязки Telegram.
  emailVerified: boolean;
}

export type FriendshipRelationship = "SELF" | "NONE" | "FRIENDS" | "INCOMING" | "OUTGOING";

export interface FriendUserDto {
  id: number;
  username: string;
  hasAvatar: boolean;
}

export interface FriendRequestsDto {
  incoming: FriendUserDto[];
  outgoing: FriendUserDto[];
}

// Private profiles return only their identity/relationship; statistics stay on the server.
export interface UserProfileDto extends FriendUserDto {
  privateProfile: boolean;
  accessible: boolean;
  registeredAt: string | null;
  rating: number | null;
  solvedTasks: number | null;
  submissionCount: number | null;
  friendCount: number | null;
  relationship: FriendshipRelationship;
  profileArtText: string | null;
}

export interface UserActivityDto {
  from: string;
  to: string;
  timeZone: "Europe/Moscow";
  totalSubmissions: number;
  days: { date: string; count: number }[];
}

export interface DailySubmissionDto extends SubmissionHistoryItemDto {
  lessonId: number;
  lessonName: string;
  taskType: AdminTaskType;
}

export interface DailySubmissionsDto {
  date: string;
  page: number;
  hasNext: boolean;
  items: DailySubmissionDto[];
}

// Payload регистрации.
export interface RegisterUserPayload {
  // Username: 3-32 символа, латиница/цифры/_.
  username: string;
  // Email пользователя.
  email: string;
  // Пароль не сохраняется на фронте.
  password: string;
}

// Payload входа.
export interface LoginUserPayload {
  // Логин или email пользователя (ключ username сохранён для совместимости с API).
  username: string;
  // Пароль нужен только для запроса login и не сохраняется.
  password: string;
}

// Ответ auth endpoint.
export interface AuthResponseDto {
  // JWT/access token.
  accessToken: string;
  // Тип токена, обычно Bearer.
  tokenType: "Bearer" | string;
  // Краткая информация о пользователе.
  user: AuthUserDto;
}

export interface TelegramAuthPayload {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  authDate: number;
  hash: string;
}

// Коды auth-ошибок, которые UI показывает человекочитаемо.
export type AuthErrorCode =
  | "validation"
  | "backend"
  | "unauthorized"
  | "duplicate_username"
  | "duplicate_email"
  | "missing_token";

// Денежное значение для курса.
export interface MoneyDto {
  // Числовая сумма пригодится для будущей передачи в платежный API.
  amount: number;
  // Валюта суммы.
  currency: CurrencyCode;
  // Готовая строка для отображения в интерфейсе.
  formatted: string;
}

// Курс в каталоге и на checkout-странице.
export interface CourseDto {
  multilingual?: boolean;
  // Стабильный URL-ключ курса.
  slug: string;
  // Название курса.
  title: string;
  // Краткое описание курса.
  description: string;
  // Изображение карточки курса.
  imageUrl: string;
  // Короткая маркетинговая метка на карточке.
  badge: string;
  // Количество уроков числом.
  lessonsCount: number;
  // Готовая подпись количества уроков для UI.
  lessonsLabel: string;
  // Текущая цена.
  price: MoneyDto;
  // Старая цена для показа скидки.
  oldPrice: MoneyDto;
  // Статус доступа к курсу.
  access: CourseAccessStatus;
}

// Способ оплаты на checkout-странице.
export interface CartResponseDto {
  courseIds: number[];
}

export interface CourseAccessResponseDto {
  access: boolean;
}

export interface LessonLearnResponseDto {
  acceptedTaskIds: number[];
  hasAccess: boolean;
  course: AdminCourseDto;
  module: AdminModuleDto;
  lesson: AdminLessonDto;
  tasks: LearnerTaskDto[];
}

export interface PaymentMethodDto {
  // ID метода нужен для логики выбора.
  id: PaymentMethodId;
  // Название метода в UI.
  title: string;
  // Краткое описание метода.
  description: string;
  // Бейдж справа в карточке метода.
  tag: string;
  // Флаг готовности метода к оплате.
  enabled: boolean;
}

// Тип задачи из backend enum TaskType.
export type AdminTaskType = "TEST" | "CODE" | "NUMERIC";

// DTO курса из backend CourseDTO.
export interface AdminCourseDto {
  multilingual?: boolean;
  availableLanguages?: SubmissionLanguage[];
  // ID курса из базы.
  id: number;
  // Название курса.
  name: string;
  // Описание курса.
  description: string;
  // Цена в обычной валюте, backend хранит BigDecimal.
  price: number | null;
  // Цена в Telegram Stars, backend хранит BigDecimal.
  priceInStars: number | null;
}

export interface CourseCatalogBackendDto extends AdminCourseDto {
  lessonsCount: number;
}

// Payload для POST /api/courses.
export interface AdminCourseCreatePayload {
  multilingual?: boolean;
  availableLanguages?: SubmissionLanguage[];
  // Название курса.
  name: string;
  // Описание курса.
  description: string;
  // Цена в обычной валюте.
  price: number | null;
  // Цена в Telegram Stars.
  priceInStars: number | null;
}

// DTO модуля из backend ModuleDTO.
export interface AdminModuleDto {
  // Optional course level; task difficulty stars are interpreted inside this level.
  level?: 1 | 2 | 3 | null;
  // ID модуля из базы.
  id: number;
  // ID родительского курса.
  courseId: number;
  // Название модуля.
  name: string;
  // Описание модуля.
  description: string;
  // Позиция модуля внутри курса.
  position: number;
}

// Payload для POST /api/courses/{courseId}/modules.
export interface AdminModuleCreatePayload {
  level?: 1 | 2 | 3 | null;
  // Название модуля.
  name: string;
  // Описание модуля.
  description: string;
  // Позиция модуля внутри курса.
  position: number;
}

// DTO урока из backend LessonDTO.
export interface AdminLessonDto {
  contentByLanguage?: Partial<Record<SubmissionLanguage, string>>;
  // ID урока из базы.
  id: number;
  // ID родительского модуля.
  moduleId: number;
  // Название урока.
  name: string;
  // Описание урока.
  description: string;
  // Позиция урока внутри модуля.
  position: number;
  // Основной материал урока в Markdown. Для неопубликованного урока backend возвращает null.
  contentMd: string | null;
  // Флаг публикации урока.
  published: boolean;
}

// Payload для POST /api/modules/{moduleId}/lessons.
export interface AdminLessonCreatePayload {
  contentByLanguage?: Partial<Record<SubmissionLanguage, string>>;
  // Название урока.
  name: string;
  // Описание урока.
  description: string;
  // Позиция урока внутри модуля.
  position: number;
  // Основной материал урока в Markdown.
  contentMd: string | null;
  // Флаг публикации урока.
  published: boolean;
}

// DTO задачи из backend TaskDTO.
export interface AdminTaskDto {
  hints: string[];
  // ID задачи из базы.
  id: number;
  // ID родительского урока.
  lessonId: number;
  // Тип задачи: CODE, TEST или NUMERIC.
  taskType: AdminTaskType;
  // Сложность задачи: от одной до трех звезд.
  difficulty: 1 | 2 | 3;
  // Язык для CODE-задачи. Для старых задач null означает C++23.
  language: SubmissionLanguage | null;
  // Условие задачи в Markdown.
  statementMd: string;
  // Стартовый код, который CODE-задача показывает студенту.
  starterCode: string | null;
  // Ограничение времени CODE-задачи в миллисекундах.
  timeLimitMs: number | null;
  // Ограничение памяти CODE-задачи в килобайтах.
  memoryLimitKb: number | null;
  // Ограничение вывода CODE-задачи в килобайтах.
  outputLimitKb: number | null;
  // Версия набора приватных тестов CODE-задачи.
  testSetVersion: number | null;
  // Legacy-шаблон кода CODE-задачи; starterCode имеет приоритет в learner UI.
  templateCode: string | null;
  // Приватные тест-кейсы CODE-задачи. Learner UI не должен их отображать.
  testCases: string | null;
  // Варианты ответа для TEST-задачи.
  options: string[] | null;
  // Индексы правильных вариантов TEST-задачи. Learner UI не должен их отображать.
  correctOptionIndexes: number[] | null;
  // Правильный числовой ответ для NUMERIC-задачи.
  correctNumericAnswer: number | null;
}

// Payload для POST /api/lessons/{lessonId}/tasks.
export interface AdminTaskCreatePayload {
  hints?: string[];
  // Тип создаваемой задачи.
  taskType: AdminTaskType;
  // Сложность задачи: от одной до трех звезд.
  difficulty: 1 | 2 | 3;
  language: SubmissionLanguage | null;
  // Условие задачи в Markdown.
  statementMd: string;
  // Стартовый код для CODE-задачи.
  starterCode: string | null;
  // Ограничение времени CODE-задачи в миллисекундах.
  timeLimitMs: number | null;
  // Ограничение памяти CODE-задачи в килобайтах.
  memoryLimitKb: number | null;
  // Ограничение вывода CODE-задачи в килобайтах.
  outputLimitKb: number | null;
  // Версия набора приватных тестов CODE-задачи.
  testSetVersion: number | null;
  // Legacy-шаблон кода для CODE-задачи.
  templateCode: string | null;
  // Приватные тест-кейсы для CODE-задачи.
  testCases: string | null;
  // Варианты ответа для TEST-задачи.
  options: string[] | null;
  // Индексы правильных вариантов для TEST-задачи.
  correctOptionIndexes: number[] | null;
  // Правильный числовой ответ для NUMERIC-задачи.
  correctNumericAnswer: number | null;
}

// Learner DTO намеренно исключает приватные judge-тесты и правильные ответы.
export type LearnerTaskDto = Omit<
  AdminTaskDto,
  "testCases" | "correctOptionIndexes" | "correctNumericAnswer"
> & { multipleAnswersAllowed?: boolean | null };

export interface LessonTaskOutlineDto {
  id: number;
  taskType: AdminTaskType;
  difficulty: 1 | 2 | 3;
}

// Модуль курса вместе с уроками, которые нужны странице курса.
export interface CourseModuleWithLessonsDto {
  // Данные модуля из backend.
  module: AdminModuleDto;
  // Уроки только этого модуля.
  lessons: AdminLessonDto[];
}

export interface CourseStructureResponseDto {
  course: AdminCourseDto;
  modules: CourseModuleWithLessonsDto[];
}

// Полная структура страницы курса.
export interface CourseLearningViewDto {
  // Курс из backend CourseDTO.
  course: AdminCourseDto;
  // Курс, замаппленный под витринные карточки.
  catalogCourse: CourseDto;
  // Модули и уроки выбранного курса.
  modules: CourseModuleWithLessonsDto[];
  // Первый доступный урок для CTA.
  firstLesson: AdminLessonDto | null;
}

// Прогресс одного урока в личном кабинете. Backend считает только уникальные AC-задачи.
export interface LessonProgressDto {
  id: number;
  name: string;
  description: string;
  position: number;
  solvedTasks: number;
  totalTasks: number;
  progressPercent: number;
}

// Модуль купленного курса с опубликованными уроками.
export interface ModuleProgressDto {
  id: number;
  name: string;
  description: string;
  position: number;
  lessons: LessonProgressDto[];
}

// Полная карта обучения для одного купленного курса.
export interface MyCourseProgressDto {
  multilingual?: boolean;
  selectedLanguage?: SubmissionLanguage | null;
  lastLessonId?: number | null;
  lastTaskId?: number | null;
  id: number;
  name: string;
  description: string;
  solvedTasks: number;
  totalTasks: number;
  progressPercent: number;
  modules: ModuleProgressDto[];
}

// Полная структура страницы урока.
export interface LessonLearningViewDto {
  acceptedTaskIds: number[];
  hasAccess: boolean;
  // Родительский курс урока.
  course: AdminCourseDto;
  // Родительский модуль урока.
  module: AdminModuleDto;
  // Сам урок.
  lesson: AdminLessonDto;
  // Задачи урока.
  tasks: LearnerTaskDto[];
  // Основная задача урока для Sprint 2.
  primaryTask: LearnerTaskDto | null;
}

// Языки редактора; доступные варианты определяются настройками курса.
export type SubmissionLanguage = "CPP23" | "JAVA21" | "PYTHON312" | "PYPY312" | "JAVASCRIPT_ES2022" | "TYPESCRIPT5" | "CSHARP_12" | "C17" | "GO120" | "PHP81" | "RUST2021";

// Актуальный worker status плюс legacy aliases на время совместимого rollout.
export type BackendSubmissionStatus =
  | "QUEUED"
  | "COMPILING"
  | "RUNNING"
  | "FINISHED"
  | "DEMO"
  | "INFRA_ERROR"
  | "CANCELLED"
  | "COMPLETED"
  | "FAILED"
  | (string & {});

// Актуальные короткие verdicts плюс legacy длинные aliases.
export type BackendVerdict =
  | "AC"
  | "WA"
  | "CE"
  | "TLE"
  | "MLE"
  | "RE"
  | "OLE"
  | "ACCEPTED"
  | "WRONG_ANSWER"
  | "TIME_LIMIT_EXCEEDED"
  | "MEMORY_LIMIT_EXCEEDED"
  | "COMPILATION_ERROR"
  | "RUNTIME_ERROR"
  | "OUTPUT_LIMIT_EXCEEDED"
  | (string & {});

// Payload для POST /api/tasks/{taskId}/submissions.
export interface SubmissionCreatePayload {
  // Язык решения.
  language: SubmissionLanguage;
  // Исходный код решения.
  sourceCode: string;
}

// Ответ backend на создание submission.
export interface SubmissionCreatedResponseDto {
  // UUID submission.
  id: string;
  // Начальный статус очереди.
  status: BackendSubmissionStatus;
}

// Полный ответ backend на GET /api/submissions/{id}.
export interface SubmissionResponseDto {
  // Rating actually granted to this submission; absent on older backend versions.
  awardedRating?: number;
  // UUID submission.
  id: string;
  // ID задачи, к которой относится submission.
  taskId: number;
  // Язык решения.
  language?: SubmissionLanguage | string | null;
  // Текущий backend-статус.
  status: BackendSubmissionStatus;
  // Verdict после завершения, пока может быть null.
  verdict: BackendVerdict | null;
  // Время выполнения в миллисекундах, если backend уже знает значение.
  executionTime: number | null;
  // Пиковая память в килобайтах, если backend уже знает значение.
  memoryUsed: number | null;
  // Безопасное сообщение backend: compiler log, ошибка или пояснение.
  safeMessage: string | null;
  // Дата создания submission как строка LocalDateTime.
  createdAt: string;
}

export type SubmissionHistoryItemDto = Pick<SubmissionResponseDto,
  "id" | "taskId" | "language" | "status" | "verdict" | "executionTime" | "memoryUsed" | "createdAt">;

export type SubmissionHistoryPageDto = {
  items: SubmissionHistoryItemDto[];
  page: number;
  hasNext: boolean;
};

export type SubmissionHistoryDetailDto = {
  id: string;
  taskId: number;
  language?: string | null;
  sourceCode?: string | null;
  submittedAnswer?: string | null;
};

export type AnswerPayload =
  | { numericAnswer: string; selectedOptionIndexes?: never }
  | { selectedOptionIndexes: number[]; numericAnswer?: never };

export interface CourseLanguageSettingsDto {
  multilingual: boolean;
  availableLanguages: SubmissionLanguage[];
  selectedLanguage: SubmissionLanguage | null;
}

export interface RatingSummaryDto {
  rating: number;
  rank: number;
  totalUsers: number;
}

export interface LeaderboardEntryDto {
  rank: number;
  username: string;
  rating: number;
  solvedTasks: number;
}

export interface LeaderboardDto {
  entries: LeaderboardEntryDto[];
  me: LeaderboardEntryDto | null;
}

// Статус приватного ICPC-контеста, который считает backend.
export type ContestStatus = "UPCOMING" | "ACTIVE" | "ENDED";

// Задача внутри контеста; позиция задаёт порядок и используется в URL.
export interface ContestTaskDto {
  position: number;
  taskId: number;
  taskType: AdminTaskType;
  difficulty: 1 | 2 | 3;
  lessonName: string;
}

// Приватный контест. inviteToken приходит только создателю.
export interface ContestDto {
  id: number;
  title: string;
  descriptionMd: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  status: ContestStatus;
  createdByUsername: string;
  isCreator: boolean;
  inviteToken: string | null;
  participantCount: number;
  jurySeesSubmissions: boolean;
  organizerParticipates: boolean;
  tasks: ContestTaskDto[];
}

// Строка таблицы лидеров контеста.
export interface ContestLeaderboardEntryDto {
  rank: number;
  username: string;
  solved: number;
  penaltyMinutes: number;
}

export interface ContestLeaderboardDto {
  entries: ContestLeaderboardEntryDto[];
  me: ContestLeaderboardEntryDto | null;
  status: ContestStatus;
}

// Payload создания приватного контеста. startAt передаётся в ISO.
export interface ContestCreatePayload {
  title: string;
  descriptionMd: string;
  startAt: string;
  durationMinutes: number;
  taskIds: number[];
  jurySeesSubmissions: boolean;
  organizerParticipates: boolean;
}

// Посылка участника для жюри: доступна только создателю при jurySeesSubmissions.
export interface ContestSubmissionDto {
  id: string;
  username: string;
  taskPosition: number | null;
  taskId: number;
  language: string | null;
  status: BackendSubmissionStatus;
  verdict: BackendVerdict | null;
  executionTime: number | null;
  memoryUsed: number | null;
  createdAt: string;
  sourceCode: string | null;
  submittedAnswer: string | null;
}

// Одно достижение профиля. Icon — безопасное имя файла Achievement-XX.
export interface AchievementDto {
  code: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  earned: boolean;
}

// Сводка достижений: сколько получено из общего числа и полный список.
export interface AchievementsDto {
  earned: number;
  total: number;
  items: AchievementDto[];
}

// --- Админский раздел пользователей ---

// Результат поиска пользователя для администратора.
export interface AdminUserSearchDto {
  id: number;
  username: string;
  email: string;
  role: string;
  banned: boolean;
  banReason: string | null;
}

// Ручная корректировка достижения администратором.
export type AdminAchievementOverride = "granted" | "revoked";

// Достижение выбранного пользователя вместе с ручной корректировкой.
export interface AdminAchievementDto {
  code: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  earned: boolean;
  override: AdminAchievementOverride | null;
}

// Полный список достижений выбранного пользователя (30 карточек).
export interface AdminUserAchievementsDto {
  userId: number;
  username: string;
  items: AdminAchievementDto[];
}

// Payload бана/разбана пользователя.
export interface BanUserPayload {
  banned: boolean;
  reason?: string;
}

// Ответ backend после изменения статуса бана.
export interface AdminBanResultDto {
  id: number;
  username: string;
  email: string;
  role: string;
  banned: boolean;
  banReason: string | null;
}
