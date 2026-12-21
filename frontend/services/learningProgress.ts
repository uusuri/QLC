import type { LessonProgressDto, ModuleProgressDto, MyCourseProgressDto } from "@/types";

export type NextLearningLesson = {
  course: Pick<MyCourseProgressDto, "id" | "name">;
  module: Pick<ModuleProgressDto, "name">;
  lesson: Pick<
    LessonProgressDto,
    "id" | "name" | "description" | "solvedTasks" | "totalTasks" | "progressPercent"
  >;
  taskId?: number;
};

const CONTINUE_CACHE_KEY = "qlc:continue-lesson:v1";
const AUTH_TOKEN_STORAGE_KEY = "qlc:auth-token";
const CONTINUE_CACHE_EVENT = "qlc:continue-cache";

function tokenFingerprint(token: string) {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index++) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function currentTokenHash() {
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    return token ? tokenFingerprint(token) : null;
  } catch {
    return null;
  }
}

function compactLesson(next: NextLearningLesson): NextLearningLesson {
  return {
    course: { id: next.course.id, name: next.course.name },
    module: { name: next.module.name },
    lesson: {
      id: next.lesson.id,
      name: next.lesson.name,
      description: next.lesson.description ?? "",
      solvedTasks: next.lesson.solvedTasks,
      totalTasks: next.lesson.totalTasks,
      progressPercent: next.lesson.progressPercent
    },
    ...(typeof next.taskId === "number" ? { taskId: next.taskId } : {})
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCachedLesson(value: unknown): NextLearningLesson | null {
  if (!isRecord(value) || !isRecord(value.course) || !isRecord(value.module) || !isRecord(value.lesson)) {
    return null;
  }
  const { course, module, lesson } = value;
  if (
    typeof course.id !== "number" ||
    typeof course.name !== "string" ||
    typeof module.name !== "string" ||
    typeof lesson.id !== "number" ||
    typeof lesson.name !== "string" ||
    typeof lesson.description !== "string" ||
    typeof lesson.solvedTasks !== "number" ||
    typeof lesson.totalTasks !== "number" ||
    typeof lesson.progressPercent !== "number" ||
    (value.taskId !== undefined && typeof value.taskId !== "number")
  ) {
    return null;
  }
  return {
    course: { id: course.id, name: course.name },
    module: { name: module.name },
    lesson: {
      id: lesson.id,
      name: lesson.name,
      description: lesson.description,
      solvedTasks: lesson.solvedTasks,
      totalTasks: lesson.totalTasks,
      progressPercent: lesson.progressPercent
    },
    ...(typeof value.taskId === "number" ? { taskId: value.taskId } : {})
  };
}

export function readCachedNextLearningLesson(): NextLearningLesson | null {
  const tokenHash = currentTokenHash();
  if (!tokenHash) return null;
  try {
    const raw = window.localStorage.getItem(CONTINUE_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || parsed.tokenHash !== tokenHash) return null;
    return parseCachedLesson(parsed.next);
  } catch {
    return null;
  }
}

export function saveCachedNextLearningLesson(next: NextLearningLesson | null): void {
  if (typeof window === "undefined") return;
  const tokenHash = currentTokenHash();
  const notify = () => window.dispatchEvent(new Event(CONTINUE_CACHE_EVENT));
  try {
    if (!tokenHash || !next) {
      window.localStorage.removeItem(CONTINUE_CACHE_KEY);
    } else {
      window.localStorage.setItem(
        CONTINUE_CACHE_KEY,
        JSON.stringify({ version: 1, tokenHash, next: compactLesson(next) })
      );
    }
  } catch {
    // Storage can be unavailable in private mode; the live fetch still renders the block.
  }
  notify();
}

export function getNextLearningLesson(courses: MyCourseProgressDto[]): NextLearningLesson | null {
  // A saved position takes priority, even when the task already has an AC.
  for (const course of courses) {
    if (course.lastLessonId == null || course.lastTaskId == null) continue;
    for (const module of course.modules) {
      const lesson = module.lessons.find((item) => item.id === course.lastLessonId);
      if (lesson) return { course, module, lesson, taskId: course.lastTaskId };
    }
  }

  const orderedCourses = [...courses].sort((left, right) => left.id - right.id);

  for (const course of orderedCourses) {
    const modules = [...course.modules].sort((left, right) => left.position - right.position);
    for (const module of modules) {
      const lessons = [...module.lessons].sort((left, right) => left.position - right.position);
      const lesson = lessons.find((item) => item.totalTasks === 0 || item.progressPercent < 100);
      if (lesson) {
        return { course, module, lesson };
      }
    }
  }

  return null;
}

export function getLearningHref(nextLesson: NextLearningLesson): string {
  const path = `/lessons/${nextLesson.lesson.id}`;
  return nextLesson.taskId == null ? path : `${path}?task=${nextLesson.taskId}`;
}
