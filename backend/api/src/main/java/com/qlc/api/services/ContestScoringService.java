package com.qlc.api.services;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** ICPC scoring over contest-tagged submissions only, inside the [startAt, endAt) window. */
@Service
public class ContestScoringService {
  private final JdbcTemplate jdbc;

  public ContestScoringService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Transactional(readOnly = true)
  public List<Standing> standings(long contestId, LocalDateTime startAt, LocalDateTime endAt) {
    Map<Long, String> participants = new LinkedHashMap<>();
    jdbc.query("""
        SELECT p.user_id, u.username
        FROM contest_participants p
        JOIN users u ON u.id = p.user_id
        WHERE p.contest_id = ?
        ORDER BY p.user_id ASC
        """, rs -> {
      participants.put(rs.getLong("user_id"), rs.getString("username"));
    }, contestId);

    Map<Long, Map<Long, TaskProgress>> progress = new HashMap<>();
    jdbc.query("""
        SELECT s.user_id, s.task_id, s.verdict, s.created_at
        FROM submissions s
        JOIN contest_tasks ct ON ct.contest_id = s.contest_id AND ct.task_id = s.task_id
        WHERE s.contest_id = ?
          AND s.user_id IS NOT NULL
          AND s.status = 'FINISHED'
          AND s.created_at >= ? AND s.created_at < ?
        ORDER BY s.user_id ASC, s.task_id ASC, s.created_at ASC, s.id ASC
        """, rs -> {
      long userId = rs.getLong("user_id");
      long taskId = rs.getLong("task_id");
      String verdict = rs.getString("verdict");
      LocalDateTime createdAt = rs.getObject("created_at", LocalDateTime.class);
      TaskProgress taskProgress = progress
          .computeIfAbsent(userId, ignored -> new HashMap<>())
          .computeIfAbsent(taskId, ignored -> new TaskProgress());
      if ("AC".equals(verdict)) {
        if (taskProgress.firstAcAt == null) {
          taskProgress.firstAcAt = createdAt;
        }
      } else if (verdict != null && taskProgress.firstAcAt == null) {
        taskProgress.wrongAttempts++;
      }
    }, contestId, startAt, endAt);

    record Internal(long userId, String username, int solved, long penaltyMinutes) {
    }
    List<Internal> rows = new ArrayList<>();
    for (Map.Entry<Long, String> participant : participants.entrySet()) {
      int solved = 0;
      long penaltyMinutes = 0;
      for (TaskProgress taskProgress : progress.getOrDefault(participant.getKey(), Map.of()).values()) {
        if (taskProgress.firstAcAt == null) {
          continue;
        }
        solved++;
        penaltyMinutes += Math.max(0, Duration.between(startAt, taskProgress.firstAcAt).toMinutes());
        penaltyMinutes += 20L * taskProgress.wrongAttempts;
      }
      rows.add(new Internal(participant.getKey(), participant.getValue(), solved, penaltyMinutes));
    }
    rows.sort(Comparator.comparingInt(Internal::solved).reversed()
        .thenComparingLong(Internal::penaltyMinutes)
        .thenComparing(Internal::username));

    List<Standing> standings = new ArrayList<>(rows.size());
    int rank = 1;
    for (Internal row : rows) {
      standings.add(new Standing(rank++, row.userId(), row.username(), row.solved(), row.penaltyMinutes()));
    }
    return standings;
  }

  private static final class TaskProgress {
    private LocalDateTime firstAcAt;
    private int wrongAttempts;
  }

  public record Standing(int rank, long userId, String username, int solved, long penaltyMinutes) {
  }
}
