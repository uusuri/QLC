"use client";

import { useEffect, useRef, useState } from "react";
import { getLessonForUser, getLessonTaskOutlines } from "../services/api";
import { getTaskTitle } from "../services/taskTitle";
import type { LessonTaskOutlineDto } from "../types";

export type CourseTask = LessonTaskOutlineDto & { title: string };
type Entry = { tasks: CourseTask[]; error?: never } | { error: string; tasks?: never };

// Keep only summaries and fetch at most three lessons at once, never the entire course.
export function useCourseTasks(lessonIds: number[], userId: number | null, enabled: boolean) {
  const scope = userId ?? "public";
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const pending = useRef(new Set<string>());
  const completed = useRef(new Set<string>());
  const ids = lessonIds.join(",");
  const key = (id: number) => `${scope}:${id}`;

  useEffect(() => {
    if (!enabled) return;
    for (const id of lessonIds) {
      if (pending.current.size >= 3) break;
      const entryKey = key(id);
      if (completed.current.has(entryKey) || pending.current.has(entryKey)) continue;
      pending.current.add(entryKey);
      void (async () => {
        let entry: Entry;
        try {
          const tasks = userId === null
            ? (await getLessonTaskOutlines(id)).map((task, index) => ({ ...task, title: `Задача ${index + 1}` }))
            : (await getLessonForUser(id)).tasks.map((task, index) => ({
              id: task.id, taskType: task.taskType, difficulty: task.difficulty, title: getTaskTitle(task, index)
            }));
          entry = { tasks };
        } catch { entry = { error: "Не удалось загрузить задачи." }; }
        completed.current.add(entryKey);
        pending.current.delete(entryKey);
        setEntries(previous => ({ ...previous, [entryKey]: entry }));
      })();
    }
  }, [ids, scope, enabled, entries]);

  return {
    get: (id: number) => entries[key(id)],
    ready: enabled && lessonIds.every(id => Boolean(entries[key(id)])),
    retry: (id: number) => {
      completed.current.delete(key(id));
      setEntries(previous => {
        const next = { ...previous }; delete next[key(id)]; return next;
      });
    }
  };
}
