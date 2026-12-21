package com.qlc.shared.repositories;

import com.qlc.shared.model.entities.TaskRating;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskRatingRepository extends JpaRepository<TaskRating, Long> {
  @Query("select coalesce(sum(rating.points), 0) from TaskRating rating where rating.userId = :userId")
  long totalRating(@Param("userId") Long userId);

  @Query("select rating.points from TaskRating rating where rating.userId = :userId "
      + "and rating.taskId = :taskId and rating.submissionId = :submissionId")
  Optional<Integer> findAwardedPoints(@Param("userId") Long userId, @Param("taskId") Long taskId,
      @Param("submissionId") UUID submissionId);

  // Serializes concurrent awards for one user so the threshold is evaluated against
  // the committed rating, not a stale snapshot.
  @Query(value = "select id from users where id = :userId for update", nativeQuery = true)
  List<Long> lockUser(@Param("userId") Long userId);

  // The unique constraint arbitrates simultaneous ACs, including different worker processes.
  @Modifying
  @Query(value = """
      insert into user_task_rating (user_id, task_id, points, submission_id, awarded_at)
      values (:userId, :taskId, :points, :submissionId, :awardedAt)
      on conflict do nothing
      """, nativeQuery = true)
  int awardOnce(@Param("userId") Long userId, @Param("taskId") Long taskId,
      @Param("points") int points, @Param("submissionId") UUID submissionId,
      @Param("awardedAt") LocalDateTime awardedAt);
}
