package com.qlc.shared.services;

import com.qlc.shared.model.entities.CodeTask;
import com.qlc.shared.model.entities.Submission;
import com.qlc.shared.model.entities.User;
import com.qlc.shared.model.enums.SubmissionStatus;
import com.qlc.shared.model.enums.Verdict;
import com.qlc.shared.repositories.TaskRatingRepository;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.assertj.core.api.Assertions.assertThat;

class RatingServiceTest {
  private final TaskRatingRepository ratings = mock(TaskRatingRepository.class);
  private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
  private final RatingService service = new RatingService(ratings, jdbc);

  @ParameterizedTest
  @EnumSource(value = SubmissionStatus.class, names = "FINISHED", mode = EnumSource.Mode.EXCLUDE)
  void ignoresEveryNonFinishedStatusIncludingDemo(SubmissionStatus status) {
    Submission submission = accepted(3);
    submission.setStatus(status);
    assertThat(service.awardAccepted(submission)).isZero();
    verifyNoInteractions(ratings, jdbc);
  }

  @Test
  void ignoresWrongAnswersExcludedHistoryAndAnonymousAttempts() {
    Submission submission = accepted(3);
    submission.setVerdict(Verdict.WA);
    assertThat(service.awardAccepted(submission)).isZero();
    submission = accepted(3);
    submission.setCountsForProgress(false);
    assertThat(service.awardAccepted(submission)).isZero();
    submission = accepted(3);
    submission.setUser(null);
    assertThat(service.awardAccepted(submission)).isZero();
    submission = accepted(3);
    submission.setTask(null);
    assertThat(service.awardAccepted(submission)).isZero();
    submission = accepted(3);
    submission.setId(null);
    assertThat(service.awardAccepted(submission)).isZero();
    verifyNoInteractions(ratings, jdbc);
  }

  @ParameterizedTest
  @CsvSource({
      "1,0,100", "1,999,100", "1,1000,33", "1,4999,1",
      "2,0,200", "2,1999,200", "2,2000,66", "2,4900,66",
      "3,0,300", "3,2999,300", "3,3000,100", "3,4990,10"
  })
  void appliesDifficultyThresholdAndIntegerFloorThird(int difficulty, long currentRating, int expectedPoints) {
    Submission submission = accepted(difficulty);
    when(ratings.totalRating(1L)).thenReturn(currentRating);
    when(ratings.awardOnce(eq(1L), eq(2L), eq(expectedPoints), eq(submission.getId()), any(LocalDateTime.class)))
        .thenReturn(1);

    assertThat(service.awardAccepted(submission)).isEqualTo(expectedPoints);

    var order = inOrder(ratings);
    order.verify(ratings).lockUser(1L);
    order.verify(ratings).totalRating(1L);
    order.verify(ratings).awardOnce(eq(1L), eq(2L), eq(expectedPoints), eq(submission.getId()), any(LocalDateTime.class));
  }

  @ParameterizedTest
  @CsvSource({"5000", "5001", "10000"})
  void grantsNothingOnceRatingReachedTheCap(long currentRating) {
    when(ratings.totalRating(1L)).thenReturn(currentRating);

    assertThat(service.awardAccepted(accepted(3))).isZero();

    verify(ratings).lockUser(1L);
    verify(ratings).totalRating(1L);
    verify(ratings, never()).awardOnce(anyLong(), anyLong(), anyInt(), any(), any(LocalDateTime.class));
  }

  @ParameterizedTest
  @CsvSource({"1,4990,10", "2,4999,1", "3,4950,50", "3,4999,1"})
  void capsAwardToRemainingRoomBelowTheCap(int difficulty, long currentRating, int expectedPoints) {
    Submission submission = accepted(difficulty);
    when(ratings.totalRating(1L)).thenReturn(currentRating);
    when(ratings.awardOnce(eq(1L), eq(2L), eq(expectedPoints), eq(submission.getId()), any(LocalDateTime.class)))
        .thenReturn(1);

    assertThat(service.awardAccepted(submission)).isEqualTo(expectedPoints);
  }

  @Test
  void totalRatingCapsStoredSumAtTheMaximum() {
    when(ratings.totalRating(1L)).thenReturn(6000L);
    assertThat(service.totalRating(1L)).isEqualTo(RatingService.MAX_RATING);
    when(ratings.totalRating(1L)).thenReturn(5000L);
    assertThat(service.totalRating(1L)).isEqualTo(RatingService.MAX_RATING);
    when(ratings.totalRating(1L)).thenReturn(4999L);
    assertThat(service.totalRating(1L)).isEqualTo(4999L);
  }

  @Test
  void clampsDifficultyToSupportedRange() {
    when(ratings.totalRating(1L)).thenReturn(0L);
    when(ratings.awardOnce(eq(1L), eq(2L), anyInt(), any(UUID.class), any(LocalDateTime.class))).thenReturn(1);
    assertThat(service.awardAccepted(accepted(0))).isEqualTo(100);
    assertThat(service.awardAccepted(accepted(9))).isEqualTo(300);
  }

  @Test
  void reportsZeroWhenTheDatabaseRejectsADuplicateTaskGrant() {
    when(ratings.totalRating(1L)).thenReturn(0L);
    when(ratings.awardOnce(eq(1L), eq(2L), eq(300), any(UUID.class), any(LocalDateTime.class))).thenReturn(0);
    assertThat(service.awardAccepted(accepted(3))).isZero();
  }

  @Test
  void awardedForSubmissionReturnsStoredPointsForEligibleOwner() {
    UUID id = UUID.randomUUID();
    when(ratings.findAwardedPoints(1L, 2L, id)).thenReturn(Optional.of(200));
    assertThat(service.awardedForSubmission(1L, 2L, id)).isEqualTo(200);
    assertThat(service.awardedForSubmission(null, 2L, id)).isZero();
  }

  @Test
  void totalRatingIsZeroForAnonymousViewer() {
    assertThat(service.totalRating(null)).isZero();
    verifyNoInteractions(ratings);
  }

  private Submission accepted(int difficulty) {
    User user = new User();
    user.setId(1L);
    CodeTask task = new CodeTask();
    task.setId(2L);
    task.setDifficulty((short) difficulty);
    Submission submission = new Submission();
    submission.setId(UUID.randomUUID());
    submission.setUser(user);
    submission.setTask(task);
    submission.setStatus(SubmissionStatus.FINISHED);
    submission.setVerdict(Verdict.AC);
    return submission;
  }
}
