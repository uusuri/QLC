"use client";

import Link from "next/link";
import "./CourseProgram.css";
import { useMemo, useState, type ReactNode } from "react";
import { courseLevelTitle, groupCourseModules, taskDifficultyLabel } from "../services/courseLevels";
import { emptyProgramState, filterCourseProgram, indexCourseProgram, normalizeSearch, parseProgramSnapshot, programStorageKey } from "../services/courseProgram";
import type { CourseModuleWithLessonsDto } from "../types";
import { useAuth } from "./AuthProvider";
import { CourseLanguageControl } from "./CourseLanguageControl";
import { useCourseProgramPosition } from "./useCourseProgramPosition";
import { useCourseTasks } from "./useCourseTasks";

type Props = {
  courseId: number;
  courseName: string;
  modules: CourseModuleWithLessonsDto[];
  canStudy: boolean;
  multilingual?: boolean;
  purchase?: ReactNode;
};

export function CourseProgram({ courseId, courseName, modules, canStudy, multilingual, purchase }: Props) {
  const { user, loading: authLoading } = useAuth();
  const [saved] = useState(() => {
    try { return parseProgramSnapshot(sessionStorage.getItem(programStorageKey(courseId)), modules); } catch { return null; }
  });
  const [state, setState] = useState(saved?.state ?? emptyProgramState);
  const [mobileTopicsOpen, setMobileTopicsOpen] = useState(false);
  const indexed = useMemo(() => indexCourseProgram(modules), [modules]);
  const filtered = useMemo(() => filterCourseProgram(indexed, state), [indexed, state.query]);
  const searching = Boolean(normalizeSearch(state.query));
  const selected = indexed.find(item => item.module.id === state.selectedModule) ?? indexed[0];
  const shown = searching ? filtered : selected ? [selected] : [];
  const groups = groupCourseModules(indexed);
  const visibleLessons = shown.flatMap(item => item.lessons);
  // Search results stay folded until requested, avoiding hundreds of lesson requests.
  const isOpen = (id: number) => searching ? state.searchExpanded.includes(id) : !state.collapsedLessons.includes(id);
  const openLessonIds = visibleLessons.filter(lesson => isOpen(lesson.id)).map(lesson => lesson.id);
  const tasks = useCourseTasks(openLessonIds, canStudy ? user?.id ?? null : null, !authLoading);
  useCourseProgramPosition(courseId, state, saved, tasks.ready);

  function search(query: string) {
    setMobileTopicsOpen(false);
    setState(previous => ({ ...previous, query, searchExpanded: [] }));
  }

  function selectModule(id: number) {
    setState(previous => ({ ...previous, selectedModule: id, query: "", searchExpanded: [] }));
    setMobileTopicsOpen(false);
    if (window.scrollY > 120) document.getElementById("curriculum")?.scrollIntoView({ behavior: "instant", block: "start" });
  }

  function toggleLesson(id: number) {
    setState(previous => {
      const field = searching ? "searchExpanded" : "collapsedLessons";
      return { ...previous, [field]: previous[field].includes(id) ? previous[field].filter(value => value !== id) : [...previous[field], id] };
    });
  }

  const navigation = <nav aria-label="Темы курса">
    {groups.map(group => {
      const collapsed = state.collapsedLevels.includes(group.level);
      const label = group.level === null ? "Другие темы" : courseLevelTitle(group.level);
      return <div className="kit-course-level" key={group.level ?? "other"}>
        {groups.length > 1 && <button type="button" className="kit-course-level-toggle" aria-expanded={!collapsed}
          aria-controls={`course-level-${group.level ?? "other"}`}
          onClick={() => setState(previous => ({ ...previous, collapsedLevels: collapsed
            ? previous.collapsedLevels.filter(level => level !== group.level) : [...previous.collapsedLevels, group.level] }))}>
          <span>{label}</span><span aria-hidden="true">{collapsed ? "›" : "⌄"}</span>
        </button>}
        {(!collapsed || groups.length === 1) && <ul id={`course-level-${group.level ?? "other"}`}>
          {group.modules.map(item => <li key={item.module.id}>
            <button type="button" className="kit-course-topic" aria-current={!searching && selected?.module.id === item.module.id ? "true" : undefined}
              onClick={() => selectModule(item.module.id)}>{item.module.name}</button>
          </li>)}
        </ul>}
      </div>;
    })}
  </nav>;

  return <section id="curriculum" className="kit-curriculum" aria-label="Программа курса">
    <header className="kit-course-heading" id="purchase">
      <h1>{courseName}</h1>
      {modules.length > 0 && <div className="kit-course-search" role="search" aria-label="Поиск по программе курса">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <label className="sr-only" htmlFor={`course-search-${courseId}`}>Найти тему или урок</label>
        <input id={`course-search-${courseId}`} type="search" maxLength={200} autoComplete="off"
          placeholder="Найти тему или урок" value={state.query} onChange={event => search(event.target.value)} />
        {searching && <button type="button" aria-label="Очистить поиск" onClick={() => search("")}>×</button>}
      </div>}
    </header>
    {purchase && <div className="kit-course-purchase">{purchase}</div>}
    {modules.length === 0 ? <p className="py-6 text-muted">Программа курса готовится.</p> : <div className="kit-course-workspace">
      <aside className={`kit-course-sidebar${mobileTopicsOpen ? " is-open" : ""}`}>
        <button type="button" className="kit-course-mobile-topics" aria-expanded={mobileTopicsOpen} aria-controls="course-topic-list"
          onClick={() => setMobileTopicsOpen(open => !open)}><span>Темы курса</span><span aria-hidden="true">{mobileTopicsOpen ? "−" : "+"}</span></button>
        <div id="course-topic-list" className="kit-course-topic-list" data-program-sidebar>{navigation}</div>
      </aside>
      <div className="kit-course-content">
        <div className="kit-course-content-heading">
          <h2>{searching ? "Результаты поиска" : selected?.module.name}</h2>
          {multilingual && canStudy && <CourseLanguageControl compact courseId={courseId} />}
        </div>
        {searching && <p className="kit-course-search-status" role="status">Найдено: {visibleLessons.length}</p>}
        {visibleLessons.length === 0 ? <p className="kit-course-empty" role="status">{searching ? "Ничего не найдено. Попробуйте другое название." : "Уроки этой темы скоро появятся."}</p>
          : <>
            <div className="kit-course-columns" aria-hidden="true"><span>№</span><span>Задача</span><span>Сложность</span></div>
            {shown.map(item => <section className="kit-course-module" key={item.module.id} aria-label={item.module.name}>
              {searching && <h3 className="kit-course-result-topic">{item.module.name}</h3>}
              {item.lessons.map(lesson => {
                const open = isOpen(lesson.id);
                const entry = tasks.get(lesson.id);
                return <article className="kit-course-lesson" key={lesson.id} id={`program-lesson-${lesson.id}`} data-program-lesson={lesson.id}>
                  <div className="kit-course-lesson-heading">
                    <h3><button type="button" aria-expanded={open} aria-controls={`lesson-outline-${lesson.id}`} onClick={() => toggleLesson(lesson.id)}>
                      <span className="kit-course-caret" aria-hidden="true">{open ? "▾" : "▸"}</span><span>{lesson.name}</span>
                    </button></h3>
                    {canStudy && <Link prefetch={false} href={`/lessons/${lesson.id}`} aria-label={`Материал: ${lesson.name}`} className="kit-course-material">Материал</Link>}
                  </div>
                  {open && <div id={`lesson-outline-${lesson.id}`}>
                    {entry?.error ? <div className="kit-course-empty" role="alert">{entry.error} <button type="button" className="qlc-text-link text-acid" onClick={() => tasks.retry(lesson.id)}>Повторить</button></div>
                      : !entry?.tasks ? <div className="kit-course-task-loading" role="status">Загружаем задачи…</div>
                      : entry.tasks.length ? <ol className="kit-course-tasks" aria-label={`Задачи урока «${lesson.name}»`}>
                        {entry.tasks.map((task, index) => {
                          const difficulty = [1, 2, 3].includes(task.difficulty) ? task.difficulty : 1;
                          const difficultyLabel = taskDifficultyLabel(difficulty, item.module.level);
                          return <li key={task.id} className="kit-course-task">
                            <span className="kit-course-task-number" aria-hidden="true">{index + 1}</span>
                            {canStudy ? <Link prefetch={false} href={`/lessons/${lesson.id}?task=${task.id}`} className="kit-course-task-name">{task.title}</Link> : <span className="kit-course-task-name">{task.title}</span>}
                            <span className="kit-course-difficulty" aria-label={difficultyLabel} title={difficultyLabel}><span aria-hidden="true">{"★".repeat(difficulty)}<span>{"☆".repeat(3 - difficulty)}</span></span></span>
                          </li>;
                        })}
                      </ol> : <p className="kit-course-empty">В этом уроке только материал.</p>}
                  </div>}
                </article>;
              })}
            </section>)}
          </>}
      </div>
    </div>}
  </section>;
}
