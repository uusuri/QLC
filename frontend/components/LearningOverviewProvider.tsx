"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { usePathname } from "next/navigation";

import { useAuth } from "@/components/AuthProvider";
import { getMyLearningCourses } from "@/services/api";
import { getNextLearningLesson, saveCachedNextLearningLesson } from "@/services/learningProgress";
import type { MyCourseProgressDto } from "@/types";

const LearningOverviewContext = createContext<MyCourseProgressDto[]>([]);
const LearningOverviewLoadedContext = createContext(false);

export function LearningOverviewProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { loading, user } = useAuth();
  const [courses, setCourses] = useState<MyCourseProgressDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user) {
      setCourses([]);
      setLoaded(true);
      saveCachedNextLearningLesson(null);
      return;
    }

    let active = true;
    setLoaded(false);

    let requestId = 0;
    const refresh = () => {
      const currentRequest = ++requestId;
      getMyLearningCourses()
        .then((nextCourses) => {
          if (active && currentRequest === requestId) {
            setCourses(nextCourses);
            setLoaded(true);
            saveCachedNextLearningLesson(getNextLearningLesson(nextCourses));
          }
        })
        .catch(() => {
          if (active && currentRequest === requestId) {
            setCourses([]);
            setLoaded(true);
          }
        });
    };
    refresh();
    window.addEventListener("qlc:learning-updated", refresh);

    return () => {
      active = false;
      window.removeEventListener("qlc:learning-updated", refresh);
    };
  }, [loading, user?.id, pathname]);

  return (
    <LearningOverviewLoadedContext.Provider value={loaded}>
      <LearningOverviewContext.Provider value={courses}>
        {children}
      </LearningOverviewContext.Provider>
    </LearningOverviewLoadedContext.Provider>
  );
}

export function useLearningOverview() {
  return useContext(LearningOverviewContext);
}

export function useLearningOverviewLoaded() {
  return useContext(LearningOverviewLoadedContext);
}
