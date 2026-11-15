package com.qlc.api.repositories;

import org.springframework.data.jpa.repository.JpaRepository;

import com.qlc.shared.model.entities.Task;

import java.util.List;

public interface TaskRepository extends JpaRepository<Task, Long> {
  @org.springframework.data.jpa.repository.Query("select t from Task t where t.lesson.id = :lessonId order by t.difficulty, t.id")
  List<Task> findByLessonId(Long lessonId);
}
