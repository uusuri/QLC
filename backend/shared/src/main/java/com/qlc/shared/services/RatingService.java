package com.qlc.shared.services;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.qlc.shared.model.dtos.RatingSummary;
import com.qlc.shared.model.entities.Submission;
import com.qlc.shared.model.enums.SubmissionStatus;
import com.qlc.shared.model.enums.Verdict;
import com.qlc.shared.repositories.TaskRatingRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RatingService {
  public static final int MAX_RATING = 5000;

  // The SQL literals below mirror MAX_RATING so legacy awards above the cap are
  // never shown or ranked above it.
  private static final String RATED_PUBLIC_USERS = """
      SELECT u.id, u.username, r.rating, COALESCE(s.solved, 0) AS solved
      FROM users u
      JOIN (
        SELECT user_id, LEAST(SUM(points), 5000) AS rating
        FROM user_task_rating
        GROUP BY user_id
      ) r ON r.user_id = u.id
      LEFT JOIN (
        SELECT user_id, COUNT(DISTINCT task_id) AS solved
        FROM submissions
        WHERE status = 'FINISHED' AND verdict = 'AC' AND counts_for_progress = TRUE
        GROUP BY user_id
      ) s ON s.user_id = u.id
      WHERE NOT u.private_profile AND r.rating > 0
      """;

  private final TaskRatingRepository ratings;
  private final JdbcTemplate jdbc;

  public RatingService(TaskRatingRepository ratings, JdbcTemplate jdbc) {
    this.ratings = ratings;
    this.jdbc = jdbc;
  }

  @Transactional(readOnly = true)
  public RatingSummary summary(Long userId) {
    long rating = totalRating(userId);
    long totalUsers = countPublicRatedUsers();
    return new RatingSummary(rating, rank(userId, rating), totalUsers);
  }

  @Transactional(readOnly = true)
  public long totalRating(Long userId) {
    return userId == null ? 0 : Math.min(ratings.totalRating(userId), MAX_RATING);
  }

  /** Commit the rating and accepted result together, or roll both back. */
  @Transactional(propagation = Propagation.MANDATORY)
  public int awardAccepted(Submission submission) {
    if (submission.getStatus() != SubmissionStatus.FINISHED || submission.getVerdict() != Verdict.AC
        || !submission.isCountsForProgress() || submission.getUser() == null
        || submission.getUser().getId() == null || submission.getTask() == null
        || submission.getTask().getId() == null || submission.getId() == null) return 0;

    int difficulty = Math.max(1, Math.min(3, submission.getTask().getDifficulty()));
    int base = difficulty * 100;
    int threshold = difficulty * 1000;
    Long userId = submission.getUser().getId();
    ratings.lockUser(userId);
    long current = totalRating(userId);
    if (current >= MAX_RATING) return 0;
    int points = current >= threshold ? base / 3 : base;
    points = (int) Math.min(points, MAX_RATING - current);
    if (points <= 0) return 0;
    int inserted = ratings.awardOnce(userId, submission.getTask().getId(), points,
        submission.getId(), LocalDateTime.now());
    return inserted == 1 ? points : 0;
  }

  @Transactional(readOnly = true)
  public int awardedForSubmission(Long userId, Long taskId, UUID submissionId) {
    if (userId == null) return 0;
    return ratings.findAwardedPoints(userId, taskId, submissionId).orElse(0);
  }

  @Transactional(readOnly = true)
  public Leaderboard leaderboard(Long viewerId) {
    List<LeaderboardEntry> entries = jdbc.query("""
        SELECT username, rating, solved,
               ROW_NUMBER() OVER (ORDER BY rating DESC, solved DESC, username ASC) AS pos
        FROM (
        """ + RATED_PUBLIC_USERS + """
        ) public_ratings
        ORDER BY rating DESC, solved DESC, username ASC
        LIMIT 50
        """, (row, number) -> new LeaderboardEntry(
        row.getLong("pos"), row.getString("username"), row.getLong("rating"), row.getLong("solved")));

    LeaderboardEntry me = null;
    if (viewerId != null) {
      List<MeRow> rows = jdbc.query("""
          SELECT u.username, COALESCE(r.rating, 0) AS rating, COALESCE(s.solved, 0) AS solved
          FROM users u
          LEFT JOIN (
            SELECT user_id, LEAST(SUM(points), 5000) AS rating
            FROM user_task_rating
            GROUP BY user_id
          ) r ON r.user_id = u.id
          LEFT JOIN (
            SELECT user_id, COUNT(DISTINCT task_id) AS solved
            FROM submissions
            WHERE status = 'FINISHED' AND verdict = 'AC' AND counts_for_progress = TRUE
            GROUP BY user_id
          ) s ON s.user_id = u.id
          WHERE u.id = ?
          """, (row, number) -> new MeRow(
          row.getString("username"), row.getLong("rating"), row.getLong("solved")), viewerId);
      if (!rows.isEmpty()) {
        MeRow row = rows.get(0);
        me = new LeaderboardEntry(rank(viewerId, row.rating()), row.username(), row.rating(), row.solved());
      }
    }
    return new Leaderboard(entries, me);
  }

  private long countPublicRatedUsers() {
    return jdbc.queryForObject("""
        SELECT COUNT(*)
        FROM users u
        JOIN (
          SELECT user_id, LEAST(SUM(points), 5000) AS rating
          FROM user_task_rating
          GROUP BY user_id
        ) r ON r.user_id = u.id
        WHERE NOT u.private_profile AND r.rating > 0
        """, Long.class);
  }

  private long rank(Long userId, long rating) {
    if (userId == null || rating <= 0) return 0;
    List<Long> rows = jdbc.query("""
        SELECT numbers.pos
        FROM (
          SELECT id, ROW_NUMBER() OVER (ORDER BY rating DESC, solved DESC, username ASC) AS pos
          FROM (
        """ + RATED_PUBLIC_USERS + """
          ) public_ratings
        ) numbers
        WHERE numbers.id = ?
        """, (row, number) -> row.getLong("pos"), userId);
    return rows.isEmpty() ? 0 : rows.get(0);
  }

  private record MeRow(String username, long rating, long solved) {
  }

  public record LeaderboardEntry(long rank, String username, long rating, long solvedTasks) {
  }

  @JsonInclude(JsonInclude.Include.ALWAYS)
  public record Leaderboard(List<LeaderboardEntry> entries, LeaderboardEntry me) {
  }
}
