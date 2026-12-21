package com.qlc.api.controllers;

import com.qlc.api.security.UserDetailsImpl;
import com.qlc.shared.model.entities.CodeTask;
import com.qlc.shared.model.entities.Course;
import com.qlc.shared.model.entities.Lesson;
import com.qlc.shared.model.entities.Submission;
import com.qlc.shared.model.entities.Task;
import com.qlc.shared.model.entities.User;
import com.qlc.shared.model.enums.Role;
import com.qlc.shared.model.enums.SubmissionStatus;
import com.qlc.shared.model.enums.Verdict;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class LeaderboardIntegrationTest {
  @Autowired EntityManager em;
  @Autowired JdbcTemplate jdbc;
  @Autowired WebApplicationContext context;
  MockMvc mvc;
  String prefix;
  Task task1, task2, task3;

  @BeforeEach
  void fixture() {
    mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    prefix = "lb" + UUID.randomUUID().toString().substring(0, 8);
    Course course = new Course();
    course.setName("Leaderboard"); course.setDescription("Test");
    course.setPrice(BigDecimal.ZERO); course.setPriceInStars(BigDecimal.ZERO);
    em.persist(course);
    var module = new com.qlc.shared.model.entities.Module();
    module.setCourse(course); module.setName("Test"); module.setDescription("Test");
    em.persist(module);
    Lesson lesson = new Lesson();
    lesson.setModule(module); lesson.setName("Test"); lesson.setDescription("Test");
    em.persist(lesson);
    task1 = task(lesson);
    task2 = task(lesson);
    task3 = task(lesson);
    em.flush();
  }

  @Test
  void myRatingRequiresAuthenticationAndUsesNoStore() throws Exception {
    mvc.perform(get("/api/users/me/rating")).andExpect(status().isUnauthorized());
    User account = account("self", false);
    em.flush();
    mvc.perform(get("/api/users/me/rating").with(user(UserDetailsImpl.build(account))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("rating").value(0))
        .andExpect(jsonPath("rank").value(0))
        .andExpect(jsonPath("totalUsers").value(0))
        .andExpect(content().string(not(containsString("PRIVATE_"))));
  }

  @Test
  void leaderboardOrdersPublicRatedUsersAndExcludesPrivateAndUnrated() throws Exception {
    User alpha = account("alpha", false);
    User bravo = account("bravo", false);
    User charlie = account("charlie", false);
    User delta = account("delta", false);
    User echo = account("echo", true);
    User yankee = account("yankee", false);
    User zulu = account("zulu", false);
    em.flush();

    award(alpha, task1.getId(), 500);
    award(bravo, task1.getId(), 500);
    award(charlie, task1.getId(), 700);
    award(echo, task1.getId(), 900);
    award(yankee, task1.getId(), 300);
    award(zulu, task1.getId(), 300);

    // alpha solved one task despite duplicates and filtered attempts.
    attempt(alpha, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(alpha, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(alpha, task2, SubmissionStatus.FINISHED, Verdict.WA, true);
    attempt(alpha, task3, SubmissionStatus.FINISHED, Verdict.AC, false);
    // bravo solved two tasks.
    attempt(bravo, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(bravo, task2, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(echo, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    em.flush();

    mvc.perform(get("/api/leaderboard"))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("entries", hasSize(5)))
        .andExpect(jsonPath("entries[0].rank").value(1))
        .andExpect(jsonPath("entries[0].username").value(charlie.getUsername()))
        .andExpect(jsonPath("entries[0].rating").value(700))
        .andExpect(jsonPath("entries[0].solvedTasks").value(0))
        .andExpect(jsonPath("entries[1].rank").value(2))
        .andExpect(jsonPath("entries[1].username").value(bravo.getUsername()))
        .andExpect(jsonPath("entries[1].rating").value(500))
        .andExpect(jsonPath("entries[1].solvedTasks").value(2))
        .andExpect(jsonPath("entries[2].rank").value(3))
        .andExpect(jsonPath("entries[2].username").value(alpha.getUsername()))
        .andExpect(jsonPath("entries[2].rating").value(500))
        .andExpect(jsonPath("entries[2].solvedTasks").value(1))
        .andExpect(jsonPath("entries[3].rank").value(4))
        .andExpect(jsonPath("entries[3].username").value(yankee.getUsername()))
        .andExpect(jsonPath("entries[4].rank").value(5))
        .andExpect(jsonPath("entries[4].username").value(zulu.getUsername()))
        .andExpect(jsonPath("me").doesNotExist())
        .andExpect(content().string(containsString("\"me\":null")))
        .andExpect(content().string(not(containsString("PRIVATE_"))));

    mvc.perform(get("/api/leaderboard").with(user(UserDetailsImpl.build(alpha))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("me.rank").value(3))
        .andExpect(jsonPath("me.username").value(alpha.getUsername()))
        .andExpect(jsonPath("me.rating").value(500))
        .andExpect(jsonPath("me.solvedTasks").value(1));

    mvc.perform(get("/api/leaderboard").with(user(UserDetailsImpl.build(echo))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("me.rank").value(0))
        .andExpect(jsonPath("me.username").value(echo.getUsername()))
        .andExpect(jsonPath("me.rating").value(900))
        .andExpect(jsonPath("me.solvedTasks").value(1));

    mvc.perform(get("/api/leaderboard").with(user(UserDetailsImpl.build(delta))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("me.rank").value(0))
        .andExpect(jsonPath("me.username").value(delta.getUsername()))
        .andExpect(jsonPath("me.rating").value(0))
        .andExpect(jsonPath("me.solvedTasks").value(0));

    mvc.perform(get("/api/users/me/rating").with(user(UserDetailsImpl.build(alpha))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("rating").value(500))
        .andExpect(jsonPath("rank").value(3))
        .andExpect(jsonPath("totalUsers").value(5));
    mvc.perform(get("/api/users/me/rating").with(user(UserDetailsImpl.build(charlie))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("rating").value(700))
        .andExpect(jsonPath("rank").value(1))
        .andExpect(jsonPath("totalUsers").value(5));
    mvc.perform(get("/api/users/me/rating").with(user(UserDetailsImpl.build(echo))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("rating").value(900))
        .andExpect(jsonPath("rank").value(0))
        .andExpect(jsonPath("totalUsers").value(5));
  }

  @Test
  void capsLegacyRatingsAboveMaximumInLeaderboardRankAndSummary() throws Exception {
    User alpha = account("capalpha", false);
    User bravo = account("capbravo", false);
    User charlie = account("capcharlie", false);
    User delta = account("capdelta", false);
    em.flush();

    award(alpha, task1.getId(), 7000);
    award(bravo, task1.getId(), 6000);
    award(charlie, task2.getId(), 5500);
    award(delta, task1.getId(), 4000);
    attempt(bravo, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(charlie, task1, SubmissionStatus.FINISHED, Verdict.AC, true);
    attempt(charlie, task2, SubmissionStatus.FINISHED, Verdict.AC, true);
    em.flush();

    mvc.perform(get("/api/leaderboard"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("entries", hasSize(4)))
        .andExpect(jsonPath("entries[0].rank").value(1))
        .andExpect(jsonPath("entries[0].username").value(charlie.getUsername()))
        .andExpect(jsonPath("entries[0].rating").value(5000))
        .andExpect(jsonPath("entries[0].solvedTasks").value(2))
        .andExpect(jsonPath("entries[1].rank").value(2))
        .andExpect(jsonPath("entries[1].username").value(bravo.getUsername()))
        .andExpect(jsonPath("entries[1].rating").value(5000))
        .andExpect(jsonPath("entries[1].solvedTasks").value(1))
        .andExpect(jsonPath("entries[2].rank").value(3))
        .andExpect(jsonPath("entries[2].username").value(alpha.getUsername()))
        .andExpect(jsonPath("entries[2].rating").value(5000))
        .andExpect(jsonPath("entries[3].rank").value(4))
        .andExpect(jsonPath("entries[3].username").value(delta.getUsername()))
        .andExpect(jsonPath("entries[3].rating").value(4000));

    mvc.perform(get("/api/leaderboard").with(user(UserDetailsImpl.build(bravo))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("me.rank").value(2))
        .andExpect(jsonPath("me.rating").value(5000));
    mvc.perform(get("/api/users/me/rating").with(user(UserDetailsImpl.build(alpha))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("rating").value(5000))
        .andExpect(jsonPath("rank").value(3))
        .andExpect(jsonPath("totalUsers").value(4));
  }

  private Task task(Lesson lesson) {
    CodeTask task = new CodeTask();
    task.setLesson(lesson); task.setStatementMd("Test");
    em.persist(task);
    return task;
  }

  private User account(String suffix, boolean privateProfile) {
    User account = new User();
    account.setUsername(prefix + suffix);
    account.setEmail("PRIVATE_" + prefix + suffix + "@example.test");
    account.setPassword("PRIVATE_PASSWORD");
    account.setRole(Role.ROLE_USER);
    account.setPrivateProfile(privateProfile);
    account.setRegistrationDate(LocalDateTime.now());
    em.persist(account);
    return account;
  }

  private void award(User account, long taskId, int points) {
    jdbc.update("INSERT INTO user_task_rating (user_id, task_id, points, submission_id, awarded_at) "
        + "VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", account.getId(), taskId, points, UUID.randomUUID());
  }

  private Submission attempt(User account, Task task, SubmissionStatus status, Verdict verdict, boolean counts) {
    Submission submission = new Submission();
    submission.setUser(account); submission.setTask(task);
    submission.setStatus(status); submission.setVerdict(verdict);
    submission.setCountsForProgress(counts);
    em.persist(submission);
    return submission;
  }
}
