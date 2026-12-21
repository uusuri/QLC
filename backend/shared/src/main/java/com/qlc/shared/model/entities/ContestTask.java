package com.qlc.shared.model.entities;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "contest_tasks",
    uniqueConstraints = @UniqueConstraint(name = "uq_contest_tasks_task", columnNames = {"contest_id", "task_id"}))
@IdClass(ContestTaskId.class)
@Getter
@Setter
@NoArgsConstructor
public class ContestTask {
  @Id
  @Column(name = "contest_id")
  private Long contestId;

  @Id
  @Column(nullable = false)
  private short position;

  // Deliberately not a foreign key: removing a task does not delete the contest.
  @Column(name = "task_id", nullable = false)
  private Long taskId;
}
