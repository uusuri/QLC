"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";

import { CourseArtwork, KitIcon } from "@/components/DesignKit";
import { useLearningOverview, useLearningOverviewLoaded } from "@/components/LearningOverviewProvider";
import { ButtonLink, Progress } from "@/components/ui";
import {
  getLearningHref,
  getNextLearningLesson,
  readCachedNextLearningLesson,
  type NextLearningLesson
} from "@/services/learningProgress";

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type ContinueLearningCardProps = {
  nextLesson: NextLearningLesson;
};

export function ContinueLearningCard({ nextLesson }: ContinueLearningCardProps) {
  const { course, lesson, module } = nextLesson;

  return <section className="kit-continue">
    <CourseArtwork title={course.name} />
    <div className="min-w-0"><p className="qlc-eyebrow">Продолжить обучение</p><p className="mt-3">{course.name} / {module.name}</p><h2>{lesson.name}</h2><p>{lesson.description || "Откройте урок и продолжайте обучение."}</p></div>
    <div className="kit-continue-actions"><Progress label={`Решено ${lesson.solvedTasks} / ${lesson.totalTasks} задач`} value={lesson.totalTasks > 0 ? lesson.progressPercent : null} /><ButtonLink href={getLearningHref(nextLesson)}>Продолжить обучение →</ButtonLink></div>
  </section>;
}

export function ContinueLearningTile({ nextLesson }: ContinueLearningCardProps) {
  const { course, lesson } = nextLesson;

  return <Link
    aria-label={`Продолжить обучение: ${course.name} — ${lesson.name}`}
    className="kit-profile-tile kit-profile-tile-link"
    href={getLearningHref(nextLesson)}
  >
    <KitIcon className="kit-profile-tile-icon" name="play" />
    <span className="kit-profile-tile-continue-title">{lesson.name}</span>
    <span className="kit-profile-tile-caption">Продолжить</span>
  </Link>;
}

export function HomeContinueLearning() {
  const courses = useLearningOverview();
  const loaded = useLearningOverviewLoaded();
  const freshLesson = getNextLearningLesson(courses);
  const [cachedLesson, setCachedLesson] = useState<NextLearningLesson | null>(null);

  useClientLayoutEffect(() => {
    const sync = () => setCachedLesson(readCachedNextLearningLesson());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("qlc:continue-cache", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("qlc:continue-cache", sync);
    };
  }, []);

  const nextLesson = freshLesson ?? (loaded ? null : cachedLesson);
  return nextLesson ? <ContinueLearningCard nextLesson={nextLesson} /> : null;
}
