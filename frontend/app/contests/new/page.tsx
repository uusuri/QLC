"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageState } from "@/components/PageState";
import { SiteFooter } from "@/components/SiteFooter";
import { Alert, Button, ButtonLink } from "@/components/ui";
import {
  createContest,
  getCourseCatalog,
  getCourseLearningView,
  getLessonTaskOutlines,
  getMyRating
} from "@/services/api";
import {
  canCreateContest,
  CONTEST_CREATE_MIN_RATING,
  CONTEST_DEFAULT_DURATION_MINUTES,
  CONTEST_MAX_DURATION_MINUTES,
  CONTEST_MAX_TASKS,
  CONTEST_MIN_DURATION_MINUTES,
  contestCreateError,
  contestTaskTypeLabel,
  defaultContestStartValue,
  parseDateTimeLocalValue
} from "@/services/contests";
import type {
  AdminTaskType,
  CourseDto,
  CourseLearningViewDto,
  LessonTaskOutlineDto
} from "@/types";

type SelectedTask = {
  id: number;
  taskType: AdminTaskType;
  difficulty: 1 | 2 | 3;
  lessonName: string;
};

export default function NewContestPage() {
  const router = useRouter();
  const { loading: authLoading, user } = useAuth();

  const [rating, setRating] = useState<number | null>(null);
  const [ratingLoading, setRatingLoading] = useState(true);
  const [ratingError, setRatingError] = useState("");
  const [ratingAttempt, setRatingAttempt] = useState(0);

  const [courses, setCourses] = useState<CourseDto[] | null>(null);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState("");
  const [courseSlug, setCourseSlug] = useState("");
  const [view, setView] = useState<CourseLearningViewDto | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [outlines, setOutlines] = useState<LessonTaskOutlineDto[] | null>(null);
  const [outlinesLoading, setOutlinesLoading] = useState(false);
  const [outlinesError, setOutlinesError] = useState("");

  const [title, setTitle] = useState("");
  const [descriptionMd, setDescriptionMd] = useState("");
  const [startAtLocal, setStartAtLocal] = useState(() => defaultContestStartValue());
  const [durationInput, setDurationInput] = useState(String(CONTEST_DEFAULT_DURATION_MINUTES));
  const [organizerParticipates, setOrganizerParticipates] = useState(true);
  const [jurySeesSubmissions, setJurySeesSubmissions] = useState(false);
  const [selectedTasks, setSelectedTasks] = useState<SelectedTask[]>([]);
  const [selectionError, setSelectionError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirectTo=%2Fcontests%2Fnew");
      return;
    }

    const controller = new AbortController();
    let ignore = false;
    setRatingLoading(true);
    setRatingError("");
    void getMyRating(controller.signal).then((summary) => {
      if (!ignore) setRating(summary.rating);
    }).catch(() => {
      if (!ignore && !controller.signal.aborted) setRatingError("Не удалось получить рейтинг. Попробуйте ещё раз.");
    }).finally(() => {
      if (!ignore) setRatingLoading(false);
    });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [authLoading, ratingAttempt, router, user?.id]);

  useEffect(() => {
    if (authLoading || !user) return;
    let ignore = false;
    setCoursesLoading(true);
    setCoursesError("");
    void getCourseCatalog().then((items) => {
      if (!ignore) setCourses(items);
    }).catch((error) => {
      if (!ignore) setCoursesError(error instanceof Error ? error.message : "Не удалось загрузить каталог курсов.");
    }).finally(() => {
      if (!ignore) setCoursesLoading(false);
    });
    return () => { ignore = true; };
  }, [authLoading, user?.id]);

  useEffect(() => {
    setView(null);
    setViewError("");
    setOutlines(null);
    setOutlinesError("");
    setLessonId("");
    if (!courseSlug) return;
    let ignore = false;
    setViewLoading(true);
    void getCourseLearningView(courseSlug).then((data) => {
      if (ignore) return;
      if (!data) setViewError("Курс не найден.");
      else setView(data);
    }).catch((error) => {
      if (!ignore) setViewError(error instanceof Error ? error.message : "Не удалось загрузить программу курса.");
    }).finally(() => {
      if (!ignore) setViewLoading(false);
    });
    return () => { ignore = true; };
  }, [courseSlug]);

  useEffect(() => {
    setOutlines(null);
    setOutlinesError("");
    if (!lessonId) return;
    let ignore = false;
    setOutlinesLoading(true);
    void getLessonTaskOutlines(Number(lessonId)).then((items) => {
      if (!ignore) setOutlines(items);
    }).catch((error) => {
      if (!ignore) setOutlinesError(error instanceof Error ? error.message : "Не удалось загрузить задачи урока.");
    }).finally(() => {
      if (!ignore) setOutlinesLoading(false);
    });
    return () => { ignore = true; };
  }, [lessonId]);

  if (authLoading || !user) {
    return <PageState
      eyebrow={authLoading ? "Загрузка" : "Требуется вход"}
      showLoginAction={!authLoading}
      showPrimaryAction={false}
      title={authLoading ? "Загрузка..." : "Требуется вход"}
      text={authLoading ? "Проверяем сессию." : "Войдите в аккаунт, чтобы создать контест."}
    />;
  }

  if (ratingLoading) {
    return <PageState eyebrow="Загрузка" title="Проверяем рейтинг..." text="Создание контестов доступно при рейтинге выше 1000." />;
  }

  if (ratingError) {
    return <PageState eyebrow="Ошибка" title="Не удалось проверить рейтинг" text={ratingError}>
      <Button className="mt-4" onClick={() => setRatingAttempt((value) => value + 1)}>Повторить</Button>
    </PageState>;
  }

  if (!canCreateContest(rating)) {
    return <PageState
      actionHref="/contests"
      actionText="К контестам"
      eyebrow="Недоступно"
      title="Создание контестов недоступно"
      text={`Создавать приватные ICPC-контесты могут пользователи с рейтингом выше ${CONTEST_CREATE_MIN_RATING.toLocaleString("ru-RU")}. Ваш рейтинг: ${(rating ?? 0).toLocaleString("ru-RU")}.`}
    />;
  }

  const lessons = view
    ? view.modules.flatMap((item) => item.lessons.filter((lesson) => lesson.published).map((lesson) => ({
      id: lesson.id,
      name: lesson.name,
      moduleName: item.module.name
    })))
    : [];
  const selectedLesson = lessons.find((lesson) => String(lesson.id) === lessonId) ?? null;
  const selectedIds = new Set(selectedTasks.map((task) => task.id));
  const lessonsById = new Map<number, string>();
  for (const item of view?.modules ?? []) {
    for (const lesson of item.lessons) lessonsById.set(lesson.id, lesson.name);
  }

  const toggleTask = (outline: LessonTaskOutlineDto) => {
    setSelectionError("");
    setSelectedTasks((previous) => {
      if (previous.some((task) => task.id === outline.id)) {
        return previous.filter((task) => task.id !== outline.id);
      }
      if (previous.length >= CONTEST_MAX_TASKS) {
        setSelectionError(`Можно выбрать не более ${CONTEST_MAX_TASKS} задач.`);
        return previous;
      }
      return [...previous, {
        id: outline.id,
        taskType: outline.taskType,
        difficulty: outline.difficulty,
        lessonName: selectedLesson?.name ?? lessonsById.get(Number(lessonId)) ?? "Задача"
      }];
    });
  };

  const moveTask = (index: number, delta: -1 | 1) => {
    setSelectedTasks((previous) => {
      const target = index + delta;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setFormError("");
    setSubmitError("");
    const durationMinutes = Number(durationInput);
    const error = contestCreateError({
      title,
      startAtLocal,
      durationMinutes,
      taskIds: selectedTasks.map((task) => task.id)
    });
    if (error) {
      setFormError(error);
      return;
    }
    const startAt = parseDateTimeLocalValue(startAtLocal);
    if (!startAt) {
      setFormError("Укажите корректное время старта.");
      return;
    }
    setSubmitting(true);
    try {
      const contest = await createContest({
        title: title.trim(),
        descriptionMd,
        startAt,
        durationMinutes,
        taskIds: selectedTasks.map((task) => task.id),
        organizerParticipates,
        jurySeesSubmissions
      });
      router.replace(`/contests/${contest.id}`);
    } catch (failure) {
      setSubmitError(failure instanceof Error ? failure.message : "Не удалось создать контест. Попробуйте ещё раз.");
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="kit-shell"><main className="kit-page" id="main-content" tabIndex={-1}>
    <div className="kit-back-row"><Link className="qlc-text-link" href="/contests">← К контестам</Link></div>
    <header className="kit-contest-page-header">
      <div>
        <h1>Создать контест</h1>
      </div>
    </header>

    <form className="kit-contest-form" onSubmit={handleSubmit} noValidate>
      <section className="kit-contest-form-section">
        <label className="kit-contest-field">Название
          <input className="kit-input" type="text" value={title} maxLength={150} required
            onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="kit-contest-field">Описание
          <textarea className="kit-input kit-contest-textarea" value={descriptionMd}
            onChange={(event) => setDescriptionMd(event.target.value)} />
        </label>
        <div className="kit-contest-form-row">
          <label className="kit-contest-field">Старт
            <input className="kit-input" type="datetime-local" value={startAtLocal} required
              onChange={(event) => setStartAtLocal(event.target.value)} />
          </label>
          <label className="kit-contest-field">Длительность, мин
            <input className="kit-input" type="number" min={CONTEST_MIN_DURATION_MINUTES}
              max={CONTEST_MAX_DURATION_MINUTES} step={1} value={durationInput} required
              onChange={(event) => setDurationInput(event.target.value)} />
          </label>
        </div>
        <div className="kit-contest-form-checks" role="group" aria-label="Настройки жюри">
          <label className="kit-contest-checkbox">
            <input type="checkbox" checked={organizerParticipates}
              onChange={(event) => setOrganizerParticipates(event.target.checked)} />
            <span>Я участвую</span>
          </label>
          <label className="kit-contest-checkbox">
            <input type="checkbox" checked={jurySeesSubmissions}
              onChange={(event) => setJurySeesSubmissions(event.target.checked)} />
            <span>Жюри видит все посылки</span>
          </label>
        </div>
      </section>

      <section className="kit-contest-form-section" aria-labelledby="contest-tasks-heading">
        <div className="kit-contest-card-head">
          <h2 id="contest-tasks-heading">Задачи</h2>
          <span className="kit-contest-counter">{selectedTasks.length} / {CONTEST_MAX_TASKS}</span>
        </div>

        <div className="kit-contest-form-row">
          <label className="kit-contest-field">Курс
            <select className="kit-input" value={courseSlug} disabled={coursesLoading}
              onChange={(event) => setCourseSlug(event.target.value)}>
              <option value="">{coursesLoading ? "Загружаем курсы…" : "Выберите курс"}</option>
              {(courses ?? []).map((course) => <option key={course.slug} value={course.slug}>{course.title}</option>)}
            </select>
          </label>
          <label className="kit-contest-field">Урок
            <select className="kit-input" value={lessonId} disabled={!view || viewLoading || lessons.length === 0}
              onChange={(event) => setLessonId(event.target.value)}>
              <option value="">{viewLoading ? "Загружаем уроки…" : lessons.length ? "Выберите урок" : "Нет опубликованных уроков"}</option>
              {lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.moduleName} / {lesson.name}</option>)}
            </select>
          </label>
        </div>

        {coursesError && <Alert title="Не удалось загрузить курсы" tone="danger">
          <p>{coursesError}</p>
        </Alert>}
        {viewError && <Alert title="Не удалось загрузить курс" tone="danger"><p>{viewError}</p></Alert>}
        {viewLoading && <p role="status" className="kit-contest-hint">Загружаем программу курса…</p>}

        {lessonId && <div className="kit-contest-outlines">
          {outlinesLoading && <p role="status" className="kit-contest-hint">Загружаем задачи урока…</p>}
          {outlinesError && <Alert title="Не удалось загрузить задачи" tone="danger"><p>{outlinesError}</p></Alert>}
          {!outlinesLoading && !outlinesError && outlines && outlines.length === 0
            && <p className="kit-contest-hint">В этом уроке пока нет задач.</p>}
          {!outlinesLoading && !outlinesError && outlines && outlines.length > 0 && <ul className="kit-contest-outline-list">
            {outlines.map((outline, index) => {
              const checked = selectedIds.has(outline.id);
              return <li key={outline.id}>
                <label className={`kit-contest-outline ${checked ? "is-selected" : ""}`}>
                  <input type="checkbox" checked={checked}
                    disabled={!checked && selectedTasks.length >= CONTEST_MAX_TASKS}
                    onChange={() => toggleTask(outline)} />
                  <span>Задача {index + 1}</span>
                  <span className="kit-contest-tag">{contestTaskTypeLabel(outline.taskType)}</span>
                  <span className="kit-contest-stars" aria-label={`Сложность ${outline.difficulty} из 3`}>
                    {"★".repeat(outline.difficulty)}{"☆".repeat(3 - outline.difficulty)}
                  </span>
                </label>
              </li>;
            })}
          </ul>}
        </div>}

        {selectionError && <p className="kit-contest-error" role="alert">{selectionError}</p>}

        <div className="kit-contest-selected">
          {selectedTasks.length === 0
            ? <p className="kit-contest-hint">1–{CONTEST_MAX_TASKS} задач</p>
            : <ol className="kit-contest-selected-list">
              {selectedTasks.map((task, index) => <li key={task.id}>
                <span>{task.lessonName} · {contestTaskTypeLabel(task.taskType)} · {"★".repeat(task.difficulty)}{"☆".repeat(3 - task.difficulty)}</span>
                <span className="kit-contest-selected-actions">
                  <button type="button" aria-label={`Переместить задачу ${index + 1} выше`} disabled={index === 0}
                    onClick={() => moveTask(index, -1)}>↑</button>
                  <button type="button" aria-label={`Переместить задачу ${index + 1} ниже`} disabled={index === selectedTasks.length - 1}
                    onClick={() => moveTask(index, 1)}>↓</button>
                  <button type="button" aria-label={`Убрать задачу ${index + 1}`}
                    onClick={() => setSelectedTasks((previous) => previous.filter((item) => item.id !== task.id))}>Убрать</button>
                </span>
              </li>)}
            </ol>}
        </div>
      </section>

      {formError && <Alert title="Проверьте форму" tone="warning"><p>{formError}</p></Alert>}
      {submitError && <Alert title="Не удалось создать контест" tone="danger"><p>{submitError}</p></Alert>}

      <div className="kit-contest-form-actions">
        <Button type="submit" loading={submitting} disabled={submitting}>Создать контест</Button>
        <ButtonLink href="/contests" variant="secondary">Отмена</ButtonLink>
      </div>
    </form>
  </main><SiteFooter /></div>;
}
