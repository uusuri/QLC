package com.qlc.api.services;

import com.qlc.api.models.dtos.AchievementDTO;
import com.qlc.api.models.dtos.AchievementsDTO;
import com.qlc.shared.model.entities.CodeTask;
import com.qlc.shared.model.entities.Course;
import com.qlc.shared.model.entities.Lesson;
import com.qlc.shared.model.entities.Module;
import com.qlc.shared.model.entities.Submission;
import com.qlc.shared.model.entities.Task;
import com.qlc.shared.model.entities.User;
import com.qlc.shared.model.enums.Role;
import com.qlc.shared.model.enums.SubmissionStatus;
import com.qlc.shared.model.enums.Verdict;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = { "app.profiles.activity.storage-zone=UTC",
    "spring.jpa.properties.hibernate.type.java_time_use_direct_jdbc=true" })
@ActiveProfiles("test")
@Transactional
class AchievementServiceTest {
  private static final LocalDate BASE_DAY = LocalDate.of(2026, 1, 1);

  @Autowired EntityManager em;
  @Autowired AchievementService achievements;

  User learner;

  @BeforeEach
  void fixture() {
    learner = account("achievement-service-" + UUID.randomUUID());
    em.flush();
  }

  @Test
  void newUserHasThirtyLockedAchievementsInCatalogueOrder() {
    AchievementsDTO result = achievements.achievementsForUser(learner.getId());

    assertThat(result.total()).isEqualTo(30);
    assertThat(result.earned()).isZero();
    assertThat(result.items()).hasSize(30);
    assertThat(result.items()).extracting(AchievementDTO::code)
        .containsExactly(java.util.stream.IntStream.rangeClosed(1, 30)
            .mapToObj(number -> "Achievement-%02d".formatted(number)).toArray(String[]::new));
    assertThat(result.items()).allSatisfy(item -> {
      assertThat(item.earned()).isFalse();
      assertThat(item.icon()).isEqualTo(item.code());
      assertThat(item.title()).isNotBlank();
      assertThat(item.description()).isNotBlank();
      assertThat(item.category()).isNotBlank();
    });
  }

  @Test
  void solvedTasksUnlockFirstFiveAndTenThresholds() {
    Lesson lesson = lesson(module(course("Practice"), "Practice module"), "Practice lesson", true);
    List<Task> tasks = new ArrayList<>();
    for (int i = 0; i < 10; i++) {
      tasks.add(task(lesson, "Task " + i));
    }
    em.flush();

    attempt(learner, tasks.get(0), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).contains("Achievement-01", "Achievement-02")
        .doesNotContain("Achievement-03", "Achievement-04", "Achievement-12");

    for (int i = 1; i < 5; i++) {
      attempt(learner, tasks.get(i), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    assertThat(earnedCodes()).contains("Achievement-03").doesNotContain("Achievement-04");

    for (int i = 5; i < 10; i++) {
      attempt(learner, tasks.get(i), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    Set<String> codes = earnedCodes();
    assertThat(codes).contains("Achievement-04", "Achievement-20", "Achievement-07", "Achievement-10",
        "Achievement-24", "Achievement-27", "Achievement-28");
    assertThat(codes).doesNotContain("Achievement-05", "Achievement-12", "Achievement-13",
        "Achievement-21", "Achievement-22", "Achievement-23");
  }

  @Test
  void distinctTopicsUnlockTopicAchievements() {
    Course course = course("Topics");
    Module module = module(course, "Topics module");
    List<Task> tasks = new ArrayList<>();
    for (int i = 0; i < 10; i++) {
      Lesson lesson = lesson(module, "Topic " + i, true);
      tasks.add(task(lesson, "Task " + i));
    }
    em.flush();

    for (int i = 0; i < 4; i++) {
      attempt(learner, tasks.get(i), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    assertThat(earnedCodes()).doesNotContain("Achievement-21", "Achievement-12");
    attempt(learner, tasks.get(4), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).contains("Achievement-21").doesNotContain("Achievement-12");
    for (int i = 5; i < 10; i++) {
      attempt(learner, tasks.get(i), BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    assertThat(earnedCodes()).contains("Achievement-12", "Achievement-22");
  }

  @Test
  void correctionsRequireFailedAttemptBeforeFirstAcceptedSubmission() {
    Course course = course("Corrections");
    Module module = module(course, "Corrections module");
    Lesson lesson = lesson(module, "Corrections lesson", true);
    List<Task> tasks = new ArrayList<>();
    for (int i = 0; i < 7; i++) {
      tasks.add(task(lesson, "Corrected task " + i));
    }
    em.flush();

    attempt(learner, tasks.get(0), BASE_DAY, SubmissionStatus.FINISHED, Verdict.WA, true);
    em.flush();
    assertThat(earnedCodes()).doesNotContain("Achievement-19", "Achievement-25", "Achievement-26");
    attempt(learner, tasks.get(0), BASE_DAY.plusDays(1), SubmissionStatus.FINISHED, Verdict.AC, true);
    Set<String> codes = earnedCodes();
    assertThat(codes).contains("Achievement-19", "Achievement-25").doesNotContain("Achievement-26");

    // An AC followed by a later WA is not a correction.
    Task acceptedFirst = tasks.get(1);
    attempt(learner, acceptedFirst, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(learner, acceptedFirst, BASE_DAY.plusDays(1), SubmissionStatus.FINISHED, Verdict.WA, true);
    // A failed contest/history attempt (counts_for_progress=false) is not a correction.
    attempt(learner, tasks.get(2), BASE_DAY, SubmissionStatus.FINISHED, Verdict.WA, false);
    attempt(learner, tasks.get(2), BASE_DAY.plusDays(1), SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).doesNotContain("Achievement-26");

    for (int i = 3; i < 7; i++) {
      attempt(learner, tasks.get(i), BASE_DAY, SubmissionStatus.FINISHED, Verdict.CE, true);
      attempt(learner, tasks.get(i), BASE_DAY.plusDays(1), SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    assertThat(earnedCodes()).contains("Achievement-26");
  }

  @Test
  void streakCountsConsecutiveCalendarDaysWithAnySubmission() {
    Lesson lesson = lesson(module(course("Streak"), "Streak module"), "Streak lesson", true);
    Task task = task(lesson, "Streak task");
    em.flush();

    // Failed non-AC submissions still count as practice days.
    for (int day = 0; day < 3; day++) {
      attempt(learner, task, BASE_DAY.plusDays(day), SubmissionStatus.FINISHED, Verdict.WA, true);
    }
    assertThat(earnedCodes()).contains("Achievement-15").doesNotContain("Achievement-16");
    for (int day = 3; day < 7; day++) {
      attempt(learner, task, BASE_DAY.plusDays(day), SubmissionStatus.FINISHED, Verdict.WA, true);
    }
    assertThat(earnedCodes()).contains("Achievement-16").doesNotContain("Achievement-17");
    for (int day = 7; day < 14; day++) {
      attempt(learner, task, BASE_DAY.plusDays(day), SubmissionStatus.FINISHED, Verdict.WA, true);
    }
    assertThat(earnedCodes()).contains("Achievement-17").doesNotContain("Achievement-18");
    for (int day = 14; day < 30; day++) {
      attempt(learner, task, BASE_DAY.plusDays(day), SubmissionStatus.FINISHED, Verdict.WA, true);
    }
    assertThat(earnedCodes()).contains("Achievement-18");
  }

  @Test
  void steadyRhythmRequiresTenDistinctTasksInsideAnyInclusiveSevenDayWindow() {
    Lesson lesson = lesson(module(course("Rhythm"), "Rhythm module"), "Rhythm lesson", true);
    List<Task> tasks = new ArrayList<>();
    for (int i = 0; i < 11; i++) {
      tasks.add(task(lesson, "Rhythm task " + i));
    }
    em.flush();

    // Nine tasks inside days 0..6 are not enough.
    for (int i = 0; i < 7; i++) {
      attempt(learner, tasks.get(i), BASE_DAY.plusDays(i), SubmissionStatus.FINISHED, Verdict.AC, true);
    }
    attempt(learner, tasks.get(7), BASE_DAY.plusDays(6), SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(learner, tasks.get(8), BASE_DAY.plusDays(6), SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).doesNotContain("Achievement-29");

    // Tenth task on day 7 leaves only nine tasks in days 1..7.
    attempt(learner, tasks.get(9), BASE_DAY.plusDays(7), SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).doesNotContain("Achievement-29");

    // Repeating an old task does not count as a new first AC.
    attempt(learner, tasks.get(0), BASE_DAY.plusDays(7), SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).doesNotContain("Achievement-29");

    // Eleventh task gives ten distinct first AC dates inside days 1..7.
    attempt(learner, tasks.get(10), BASE_DAY.plusDays(7), SubmissionStatus.FINISHED, Verdict.AC, true);
    assertThat(earnedCodes()).contains("Achievement-29");
  }

  @Test
  void completedLessonModuleAndCourseRequireAllPublishedTasksSolved() {
    Course course = course("Completion");
    Module module = module(course, "Completion module");
    Lesson first = lesson(module, "First lesson", true);
    Lesson second = lesson(module, "Second lesson", true);
    Lesson third = lesson(module, "Third lesson", true);
    Lesson hidden = lesson(module, "Hidden lesson", false);
    Task firstTask = task(first, "First task");
    Task secondTask = task(first, "Second task");
    Task thirdTask = task(second, "Third task");
    Task fourthTask = task(third, "Fourth task");
    task(hidden, "Hidden task");

    Course hiddenCourse = course("Hidden course");
    hiddenCourse.setPublished(false);
    Module hiddenModule = module(hiddenCourse, "Hidden module");
    Lesson hiddenCourseLesson = lesson(hiddenModule, "Hidden course lesson", true);
    Task hiddenCourseTask = task(hiddenCourseLesson, "Hidden course task");
    em.flush();

    attempt(learner, firstTask, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(learner, secondTask, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    Set<String> afterFirstLesson = earnedCodes();
    assertThat(afterFirstLesson).contains("Achievement-20"); // one published lesson has all tasks solved
    assertThat(afterFirstLesson).doesNotContain("Achievement-07", "Achievement-10", "Achievement-27", "Achievement-28");

    attempt(learner, thirdTask, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(learner, fourthTask, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(learner, hiddenCourseTask, BASE_DAY, SubmissionStatus.FINISHED, Verdict.AC, true);
    Set<String> codes = earnedCodes();
    assertThat(codes).contains("Achievement-07", "Achievement-10", "Achievement-23", "Achievement-24",
        "Achievement-27", "Achievement-28");
    // Hidden lesson is not required for completion, and the unpublished course is not counted.
    assertThat(codes).doesNotContain("Achievement-08", "Achievement-11");
  }

  private Set<String> earnedCodes() {
    em.flush();
    AchievementsDTO result = achievements.achievementsForUser(learner.getId());
    Set<String> codes = new HashSet<>();
    for (AchievementDTO item : result.items()) {
      if (item.earned()) {
        codes.add(item.code());
      }
    }
    return codes;
  }

  private User account(String username) {
    User account = new User();
    account.setUsername(username);
    account.setEmail("PRIVATE_" + username + "@example.test");
    account.setPassword("PRIVATE_PASSWORD");
    account.setRole(Role.ROLE_USER);
    account.setRegistrationDate(LocalDateTime.now());
    em.persist(account);
    return account;
  }

  private Course course(String name) {
    Course course = new Course();
    course.setName(name + "-" + UUID.randomUUID());
    course.setDescription("Test");
    course.setPrice(BigDecimal.ZERO);
    course.setPriceInStars(BigDecimal.ZERO);
    em.persist(course);
    return course;
  }

  private Module module(Course course, String name) {
    Module module = new Module();
    module.setCourse(course);
    module.setName(name);
    module.setDescription("Test");
    em.persist(module);
    return module;
  }

  private Lesson lesson(Module module, String name, boolean published) {
    Lesson lesson = new Lesson();
    lesson.setModule(module);
    lesson.setName(name);
    lesson.setDescription("Test");
    lesson.setPublished(published);
    em.persist(lesson);
    return lesson;
  }

  private Task task(Lesson lesson, String name) {
    CodeTask task = new CodeTask();
    task.setLesson(lesson);
    task.setStatementMd(name);
    em.persist(task);
    return task;
  }

  private Submission attempt(User user, Task task, LocalDate day, SubmissionStatus status, Verdict verdict,
      boolean counts) {
    Submission submission = new Submission();
    submission.setUser(user);
    submission.setTask(task);
    submission.setSourceCode("PRIVATE_SOURCE");
    submission.setStatus(status);
    submission.setVerdict(verdict);
    submission.setCountsForProgress(counts);
    em.persist(submission);
    submission.setCreatedAt(day.atTime(12, 0));
    return submission;
  }
}
