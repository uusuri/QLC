package com.qlc.api.services;

import com.qlc.api.models.dtos.AchievementDTO;
import com.qlc.api.models.dtos.AchievementsDTO;
import com.qlc.api.models.dtos.AdminAchievementDTO;
import com.qlc.api.models.dtos.AdminAchievementsDTO;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Computes achievements on the fly from existing submissions and the published
 * course structure. Nothing is persisted in achievements/user_achievements.
 *
 * <p>Decisions documented here are covered by integration tests:
 * <ul>
 *   <li>solved tasks use the same rule as progress/rating: FINISHED, AC,
 *       counts_for_progress=true;</li>
 *   <li>corrections require a FINISHED non-AC progress submission strictly before
 *       the task's first progress AC;</li>
 *   <li>streaks use all submissions (any status/verdict), counted by Europe/Moscow
 *       calendar days just like the activity calendar;</li>
 *   <li>the 7-day rhythm counts distinct tasks by first progress AC date inside any
 *       inclusive 7-calendar-day window;</li>
 *   <li>lesson/module/course completion only considers published courses and lessons
 *       that contain at least one task, and requires all their tasks to be solved.</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true)
public class AchievementService {
  private static final ZoneId ACTIVITY_ZONE = ZoneId.of("Europe/Moscow");

  private final JdbcTemplate jdbc;
  private final ZoneId storageZone;

  public AchievementService(JdbcTemplate jdbc,
      @Value("${app.profiles.activity.storage-zone:}") String storageZone) {
    this.jdbc = jdbc;
    this.storageZone = storageZone.isBlank() ? ZoneId.systemDefault() : ZoneId.of(storageZone);
  }

  public AchievementsDTO achievementsForUser(Long userId) {
    Stats stats = stats(userId);
    Map<String, Boolean> overrides = overrides(userId);
    List<AchievementDTO> items = new ArrayList<>(AchievementDefinition.values().length);
    for (AchievementDefinition definition : AchievementDefinition.values()) {
      boolean automatic = earned(definition, stats);
      boolean effective = overrides.getOrDefault(definition.code(), automatic);
      items.add(new AchievementDTO(definition.code(), definition.title(), definition.description(),
          definition.category(), definition.icon(), effective));
    }
    int earned = (int) items.stream().filter(AchievementDTO::earned).count();
    return new AchievementsDTO(earned, items.size(), items);
  }

  public AchievementsDTO achievementsForProfile(String username, Long viewerId) {
    AccountRow account = accountByUsername(username);
    if (account.privateProfile() && !Objects.equals(account.id(), viewerId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Это приватный профиль");
    }
    return achievementsForUser(account.id());
  }

  public AdminAchievementsDTO adminAchievementsForUser(Long userId) {
    AccountRow account = accountById(userId);
    Stats stats = stats(userId);
    Map<String, Boolean> overrides = overrides(userId);
    List<AdminAchievementDTO> items = new ArrayList<>(AchievementDefinition.values().length);
    for (AchievementDefinition definition : AchievementDefinition.values()) {
      boolean automatic = earned(definition, stats);
      Boolean override = overrides.get(definition.code());
      boolean effective = override != null ? override : automatic;
      String overrideValue = override == null ? null : (override ? "granted" : "revoked");
      items.add(new AdminAchievementDTO(definition.code(), definition.title(), definition.description(),
          definition.category(), definition.icon(), effective, overrideValue));
    }
    return new AdminAchievementsDTO(account.id(), account.username(), items);
  }

  @Transactional
  public AdminAchievementsDTO setOverride(Long userId, String code, Boolean granted) {
    AccountRow account = accountById(userId);
    AchievementDefinition definition = definitionByCode(code);
    jdbc.update("DELETE FROM user_achievement_overrides WHERE user_id = ? AND achievement_code = ?",
        account.id(), definition.code());
    if (granted != null) {
      jdbc.update("""
          INSERT INTO user_achievement_overrides (user_id, achievement_code, granted, updated_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
          """, account.id(), definition.code(), granted);
    }
    return adminAchievementsForUser(account.id());
  }

  private static AchievementDefinition definitionByCode(String code) {
    if (code != null) {
      for (AchievementDefinition definition : AchievementDefinition.values()) {
        if (definition.code().equals(code)) {
          return definition;
        }
      }
    }
    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Достижение не найдено");
  }

  private Map<String, Boolean> overrides(Long userId) {
    Map<String, Boolean> overrides = new HashMap<>();
    List<OverrideRow> rows = jdbc.query(
        "SELECT achievement_code, granted FROM user_achievement_overrides WHERE user_id = ?",
        (row, number) -> new OverrideRow(row.getString("achievement_code"), row.getBoolean("granted")), userId);
    for (OverrideRow row : rows) {
      overrides.put(row.code(), row.granted());
    }
    return overrides;
  }

  private record OverrideRow(String code, boolean granted) {
  }

  private AccountRow accountByUsername(String username) {
    List<AccountRow> rows = jdbc.query("SELECT id, username, private_profile FROM users WHERE username = ?",
        (row, number) -> new AccountRow(row.getLong("id"), row.getString("username"),
            row.getBoolean("private_profile")), username);
    if (rows.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден");
    }
    return rows.get(0);
  }

  private AccountRow accountById(Long userId) {
    List<AccountRow> rows = jdbc.query("SELECT id, username, private_profile FROM users WHERE id = ?",
        (row, number) -> new AccountRow(row.getLong("id"), row.getString("username"),
            row.getBoolean("private_profile")), userId);
    if (rows.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден");
    }
    return rows.get(0);
  }

  private Stats stats(Long userId) {
    List<SolvedTask> solvedTasks = jdbc.query("""
        SELECT t.id AS task_id, t.lesson_id, MIN(s.created_at) AS first_ac_at
        FROM submissions s JOIN tasks t ON t.id = s.task_id
        WHERE s.user_id = ? AND s.status = 'FINISHED' AND s.verdict = 'AC'
          AND s.counts_for_progress = TRUE
        GROUP BY t.id, t.lesson_id
        """, (row, number) -> new SolvedTask(row.getLong("task_id"), row.getLong("lesson_id"),
        row.getObject("first_ac_at", LocalDateTime.class)), userId);

    Set<Long> solved = new HashSet<>();
    Set<Long> solvedLessons = new HashSet<>();
    Map<Long, LocalDateTime> firstAcceptedAt = new HashMap<>();
    for (SolvedTask task : solvedTasks) {
      solved.add(task.taskId());
      solvedLessons.add(task.lessonId());
      if (task.firstAcceptedAt() != null) {
        firstAcceptedAt.put(task.taskId(), task.firstAcceptedAt());
      }
    }

    Set<Long> corrected = new HashSet<>();
    jdbc.query("""
        SELECT task_id, created_at FROM submissions
        WHERE user_id = ? AND status = 'FINISHED' AND COALESCE(verdict, '') <> 'AC'
          AND counts_for_progress = TRUE
        """, row -> {
      long taskId = row.getLong("task_id");
      LocalDateTime firstAc = firstAcceptedAt.get(taskId);
      LocalDateTime createdAt = row.getObject("created_at", LocalDateTime.class);
      if (firstAc != null && createdAt != null && createdAt.isBefore(firstAc)) {
        corrected.add(taskId);
      }
    }, userId);

    Map<Long, Set<Long>> lessonTasks = new HashMap<>();
    Map<Long, Set<Long>> moduleTasks = new HashMap<>();
    Map<Long, Set<Long>> courseTasks = new HashMap<>();
    jdbc.query("""
        SELECT t.id AS task_id, l.id AS lesson_id, m.id AS module_id, c.id AS course_id
        FROM tasks t
        JOIN lessons l ON l.id = t.lesson_id
        JOIN modules m ON m.id = l.module_id
        JOIN courses c ON c.id = m.course_id
        WHERE c.published = TRUE AND l.published = TRUE
        """, row -> {
      long taskId = row.getLong("task_id");
      add(lessonTasks, row.getLong("lesson_id"), taskId);
      add(moduleTasks, row.getLong("module_id"), taskId);
      add(courseTasks, row.getLong("course_id"), taskId);
    });

    Set<LocalDate> activityDays = new HashSet<>();
    jdbc.query("SELECT DISTINCT created_at FROM submissions WHERE user_id = ?", row -> {
      LocalDateTime createdAt = row.getObject("created_at", LocalDateTime.class);
      if (createdAt != null) {
        activityDays.add(activityDate(createdAt));
      }
    }, userId);
    int streakDays = maxStreak(activityDays);

    List<LocalDate> acceptanceDates = solvedTasks.stream()
        .map(SolvedTask::firstAcceptedAt)
        .filter(Objects::nonNull)
        .map(this::activityDate)
        .sorted()
        .toList();
    boolean steadyRhythm = hasWindowWithAtLeast(acceptanceDates, 10, 7);

    return new Stats(
        solved.size(),
        solvedLessons.size(),
        completedGroups(lessonTasks, solved),
        completedGroups(moduleTasks, solved),
        completedGroups(courseTasks, solved),
        corrected.size(),
        streakDays,
        steadyRhythm);
  }

  private static void add(Map<Long, Set<Long>> groups, long groupId, long taskId) {
    groups.computeIfAbsent(groupId, ignored -> new HashSet<>()).add(taskId);
  }

  private static int completedGroups(Map<Long, Set<Long>> groups, Set<Long> solved) {
    int completed = 0;
    for (Set<Long> tasks : groups.values()) {
      if (!tasks.isEmpty() && solved.containsAll(tasks)) {
        completed++;
      }
    }
    return completed;
  }

  private LocalDate activityDate(LocalDateTime createdAt) {
    return createdAt.atZone(storageZone).withZoneSameInstant(ACTIVITY_ZONE).toLocalDate();
  }

  private static int maxStreak(Set<LocalDate> days) {
    List<LocalDate> sorted = days.stream().sorted().toList();
    int best = 0;
    int current = 0;
    LocalDate previous = null;
    for (LocalDate day : sorted) {
      if (previous != null && day.equals(previous.plusDays(1))) {
        current++;
      } else {
        current = 1;
      }
      best = Math.max(best, current);
      previous = day;
    }
    return best;
  }

  private static boolean hasWindowWithAtLeast(List<LocalDate> sortedDates, int needed, int windowDays) {
    if (sortedDates.size() < needed) {
      return false;
    }
    int left = 0;
    for (int right = 0; right < sortedDates.size(); right++) {
      LocalDate windowEnd = sortedDates.get(left).plusDays(windowDays - 1L);
      while (sortedDates.get(right).isAfter(windowEnd)) {
        left++;
        windowEnd = sortedDates.get(left).plusDays(windowDays - 1L);
      }
      if (right - left + 1 >= needed) {
        return true;
      }
    }
    return false;
  }

  private static boolean earned(AchievementDefinition definition, Stats stats) {
    return switch (definition) {
      case FIRST_TOPIC -> stats.distinctLessons() >= 1;
      case FIRST_TASK -> stats.solved() >= 1;
      case FIVE_SOLUTIONS -> stats.solved() >= 5;
      case TEN_SOLUTIONS -> stats.solved() >= 10;
      case TWENTY_FIVE_SOLUTIONS -> stats.solved() >= 25;
      case FIFTY_SOLUTIONS -> stats.solved() >= 50;
      case FIRST_MODULE -> stats.modulesCompleted() >= 1;
      case THREE_MODULES -> stats.modulesCompleted() >= 3;
      case FIVE_MODULES -> stats.modulesCompleted() >= 5;
      case FIRST_COURSE -> stats.coursesCompleted() >= 1;
      case TWO_COURSES -> stats.coursesCompleted() >= 2;
      case TEN_TOPICS -> stats.distinctLessons() >= 10;
      case TWENTY_FIVE_TOPICS -> stats.distinctLessons() >= 25;
      case FIFTY_TOPICS -> stats.distinctLessons() >= 50;
      case THREE_DAY_STREAK -> stats.streakDays() >= 3;
      case SEVEN_DAY_STREAK -> stats.streakDays() >= 7;
      case FOURTEEN_DAY_STREAK -> stats.streakDays() >= 14;
      case THIRTY_DAY_STREAK -> stats.streakDays() >= 30;
      case RETURN_TO_TOPIC -> stats.correctedTasks() >= 1;
      case TOPIC_CONSOLIDATED -> stats.lessonsCompleted() >= 1;
      case DIFFERENT_TOPICS -> stats.distinctLessons() >= 5;
      case LAYERED_PRACTICE -> stats.distinctLessons() >= 10;
      case SEQUENCE -> stats.lessonsCompleted() >= 3;
      case FULL_REVIEW -> stats.modulesCompleted() >= 1;
      case SELF_CHECK -> stats.correctedTasks() >= 1;
      case FIVE_CORRECTIONS -> stats.correctedTasks() >= 5;
      case MODULE_PRACTICE -> stats.modulesCompleted() >= 1;
      case COURSE_PRACTICE -> stats.coursesCompleted() >= 1;
      case STEADY_RHYTHM -> stats.steadyRhythm();
      case HUNDRED_SOLUTIONS -> stats.solved() >= 100;
    };
  }

  private record AccountRow(long id, String username, boolean privateProfile) {
  }

  private record SolvedTask(long taskId, long lessonId, LocalDateTime firstAcceptedAt) {
  }

  private record Stats(int solved, int distinctLessons, int lessonsCompleted, int modulesCompleted,
      int coursesCompleted, int correctedTasks, int streakDays, boolean steadyRhythm) {
  }
}
