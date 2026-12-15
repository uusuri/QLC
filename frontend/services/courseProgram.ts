import type { CourseModuleWithLessonsDto } from "../types";
import { groupCourseModules } from "./courseLevels";

export type ProgramState = {
  query: string;
  selectedModule: number | null;
  collapsedLessons: number[];
  searchExpanded: number[];
  collapsedLevels: (1 | 2 | 3 | null)[];
};
export type ProgramSnapshot = { version: 2; state: ProgramState; scrollY: number; sidebarScrollTop: number; anchor: { id: number; offset: number } | null };
export const emptyProgramState: ProgramState = { query: "", selectedModule: null, collapsedLessons: [], searchExpanded: [], collapsedLevels: [2, 3] };
export const programStorageKey = (courseId: number) => `qlc:course-program:v2:${courseId}`;
export const normalizeSearch = (value: string) => value.toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ").trim();

export function indexCourseProgram(modules: CourseModuleWithLessonsDto[]) {
  let number = 0;
  return groupCourseModules(modules).flatMap(group => group.modules).map(item => ({
    ...item,
    lessons: item.lessons.filter(lesson => lesson.published).map(lesson => ({
      ...lesson, number: ++number,
      search: normalizeSearch(`${item.module.name} ${lesson.name} ${lesson.description ?? ""}`)
    }))
  }));
}

export function filterCourseProgram(modules: ReturnType<typeof indexCourseProgram>, filters: Pick<ProgramState, "query">) {
  const query = normalizeSearch(filters.query), words = query.split(" ").filter(Boolean);
  return modules.map(item => ({ ...item, lessons: item.lessons.filter(lesson =>
    !query || (/^\d+$/.test(query) ? lesson.number === Number(query) : words.every(word => lesson.search.includes(word)))
  ) })).filter(item => !query || item.lessons.length > 0);
}

export function parseProgramSnapshot(raw: string | null, modules: CourseModuleWithLessonsDto[]): ProgramSnapshot | null {
  if (!raw || raw.length > 100_000) return null;
  try {
    const value = JSON.parse(raw), state = value.state;
    if (value.version !== 2 || !state || typeof state.query !== "string" || state.query.length > 200 ||
      !Array.isArray(state.collapsedLessons) || !Array.isArray(state.searchExpanded) || !Array.isArray(state.collapsedLevels) ||
      typeof value.scrollY !== "number" || !Number.isFinite(value.scrollY) || value.scrollY < 0 ||
      typeof value.sidebarScrollTop !== "number" || !Number.isFinite(value.sidebarScrollTop) || value.sidebarScrollTop < 0) return null;
    const moduleIds = new Set(modules.map(item => item.module.id));
    const lessonIds = new Set(modules.flatMap(item => item.lessons.filter(lesson => lesson.published).map(lesson => lesson.id)));
    const validLessons = (ids: unknown[]) => [...new Set(ids.filter((id): id is number => typeof id === "number" && lessonIds.has(id)))];
    return { version: 2, state: {
      query: state.query,
      selectedModule: moduleIds.has(state.selectedModule) ? state.selectedModule : null,
      collapsedLessons: validLessons(state.collapsedLessons),
      searchExpanded: validLessons(state.searchExpanded),
      collapsedLevels: [...new Set<1 | 2 | 3 | null>(state.collapsedLevels.filter((level: unknown) => level === null || level === 1 || level === 2 || level === 3))]
    }, scrollY: Math.min(value.scrollY, 10_000_000), sidebarScrollTop: Math.min(value.sidebarScrollTop, 1_000_000),
    anchor: value.anchor && lessonIds.has(value.anchor.id) && typeof value.anchor.offset === "number" && Number.isFinite(value.anchor.offset)
      ? { id: value.anchor.id, offset: Math.max(-10000, Math.min(10000, value.anchor.offset)) } : null };
  } catch { return null; }
}
