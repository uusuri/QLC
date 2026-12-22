package com.qlc.api.controllers;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.qlc.api.security.UserDetailsImpl;
import com.qlc.shared.model.entities.CodeTask;
import com.qlc.shared.model.entities.Course;
import com.qlc.shared.model.entities.Lesson;
import com.qlc.shared.model.entities.NumericTask;
import com.qlc.shared.model.entities.Task;
import com.qlc.shared.model.entities.TestTask;
import com.qlc.shared.model.entities.User;
import com.qlc.shared.model.enums.Role;
import com.qlc.shared.model.enums.Verdict;
import com.qlc.shared.runs.CodeRunStore;
import com.qlc.shared.services.RatingService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.LongStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ContestIntegrationTest {
  @Autowired EntityManager em;
  @Autowired JdbcTemplate jdbc;
  @Autowired WebApplicationContext context;
  @Autowired RatingService ratings;
  @MockitoBean CodeRunStore runStore;
  MockMvc mvc;
  String prefix;
  User creator, lowRating, member, outsider, third, fourth;
  Course course;
  Lesson lesson;
  CodeTask codeTask;
  TestTask quizTask;
  NumericTask numericTask;
  CodeTask unpublishedTask;
  CodeTask paidTask;
  CodeTask starsPaidTask;

  @BeforeEach
  void fixture() {
    mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    prefix = "ct" + UUID.randomUUID().toString().substring(0, 8) + "-";
    creator = account("creator");
    lowRating = account("low");
    member = account("member");
    outsider = account("outsider");
    third = account("third");
    fourth = account("fourth");

    course = new Course();
    course.setName("Contest course " + prefix);
    course.setDescription("Test");
    course.setPrice(BigDecimal.ZERO);
    course.setPriceInStars(BigDecimal.ZERO);
    course.setPublished(true);
    em.persist(course);
    var module = new com.qlc.shared.model.entities.Module();
    module.setCourse(course);
    module.setName("Module");
    module.setDescription("Test");
    em.persist(module);
    lesson = new Lesson();
    lesson.setModule(module);
    lesson.setName("Lesson " + prefix);
    lesson.setDescription("Test");
    lesson.setPublished(true);
    em.persist(lesson);

    codeTask = new CodeTask();
    codeTask.setLesson(lesson);
    codeTask.setStatementMd("Solve code");
    codeTask.setTestCases("PRIVATE_JUDGE_INPUT");
    codeTask.setLanguage("CPP23");
    codeTask.setDifficulty((short) 2);
    em.persist(codeTask);
    quizTask = new TestTask();
    quizTask.setLesson(lesson);
    quizTask.setStatementMd("Solve quiz");
    quizTask.setOptions(List.of("A", "B"));
    quizTask.setCorrectOptionIndexes(List.of(1));
    quizTask.setDifficulty((short) 1);
    em.persist(quizTask);
    numericTask = new NumericTask();
    numericTask.setLesson(lesson);
    numericTask.setStatementMd("Solve numeric");
    numericTask.setCorrectNumericAnswer(new BigDecimal("777"));
    numericTask.setDifficulty((short) 3);
    em.persist(numericTask);

    var hiddenLesson = new Lesson();
    hiddenLesson.setModule(module);
    hiddenLesson.setName("Hidden");
    hiddenLesson.setDescription("Test");
    hiddenLesson.setPublished(false);
    em.persist(hiddenLesson);
    unpublishedTask = new CodeTask();
    unpublishedTask.setLesson(hiddenLesson);
    unpublishedTask.setStatementMd("Hidden");
    unpublishedTask.setTestCases("PRIVATE_HIDDEN");
    em.persist(unpublishedTask);

    var paidCourse = new Course();
    paidCourse.setName("Paid contest course " + prefix);
    paidCourse.setDescription("Test");
    paidCourse.setPrice(new BigDecimal("10"));
    paidCourse.setPriceInStars(BigDecimal.ZERO);
    paidCourse.setPublished(true);
    em.persist(paidCourse);
    var paidModule = new com.qlc.shared.model.entities.Module();
    paidModule.setCourse(paidCourse);
    paidModule.setName("Paid module");
    paidModule.setDescription("Test");
    em.persist(paidModule);
    var paidLesson = new Lesson();
    paidLesson.setModule(paidModule);
    paidLesson.setName("Paid lesson");
    paidLesson.setDescription("Test");
    paidLesson.setPublished(true);
    em.persist(paidLesson);
    paidTask = new CodeTask();
    paidTask.setLesson(paidLesson);
    paidTask.setStatementMd("Paid task");
    paidTask.setTestCases("PRIVATE_PAID");
    em.persist(paidTask);

    var starsCourse = new Course();
    starsCourse.setName("Stars contest course " + prefix);
    starsCourse.setDescription("Test");
    starsCourse.setPrice(BigDecimal.ZERO);
    starsCourse.setPriceInStars(new BigDecimal("10"));
    starsCourse.setPublished(true);
    em.persist(starsCourse);
    var starsModule = new com.qlc.shared.model.entities.Module();
    starsModule.setCourse(starsCourse);
    starsModule.setName("Stars module");
    starsModule.setDescription("Test");
    em.persist(starsModule);
    var starsLesson = new Lesson();
    starsLesson.setModule(starsModule);
    starsLesson.setName("Stars lesson");
    starsLesson.setDescription("Test");
    starsLesson.setPublished(true);
    em.persist(starsLesson);
    starsPaidTask = new CodeTask();
    starsPaidTask.setLesson(starsLesson);
    starsPaidTask.setStatementMd("Stars paid task");
    starsPaidTask.setTestCases("PRIVATE_STARS_PAID");
    em.persist(starsPaidTask);
    em.flush();

    award(creator, 1001);
    award(lowRating, 1000);
    when(runStore.enqueue(any())).thenReturn(1L);
  }

  @Test
  void creationRequiresRatingStrictlyAbove1000AndShowsInviteOnlyToCreator() throws Exception {
    String startAt = Instant.now().plus(Duration.ofHours(1)).truncatedTo(ChronoUnit.SECONDS).toString();
    String body = contestBody(startAt, 60, List.of(codeTask.getId(), quizTask.getId()));

    mvc.perform(post("/api/contests").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isUnauthorized());
    mvc.perform(post("/api/contests").with(as(lowRating))
        .contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests").with(as(creator))
        .contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isCreated())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("title").value("Contest title"))
        .andExpect(jsonPath("descriptionMd").value("Contest description"))
        .andExpect(jsonPath("startAt").value(startAt))
        .andExpect(jsonPath("endAt").value(Instant.parse(startAt).plus(Duration.ofMinutes(60)).toString()))
        .andExpect(jsonPath("durationMinutes").value(60))
        .andExpect(jsonPath("status").value("UPCOMING"))
        .andExpect(jsonPath("createdByUsername").value(creator.getUsername()))
        .andExpect(jsonPath("isCreator").value(true))
        .andExpect(jsonPath("jurySeesSubmissions").value(false))
        .andExpect(jsonPath("organizerParticipates").value(true))
        .andExpect(jsonPath("participantCount").value(1))
        .andExpect(jsonPath("inviteToken").isString())
        .andExpect(jsonPath("tasks", hasSize(2)))
        .andExpect(jsonPath("tasks[0].position").value(1))
        .andExpect(jsonPath("tasks[0].taskId").value(codeTask.getId().intValue()))
        .andExpect(jsonPath("tasks[0].taskType").value("CODE"))
        .andExpect(jsonPath("tasks[0].difficulty").value(2))
        .andExpect(jsonPath("tasks[0].lessonName").value(lesson.getName()))
        .andExpect(jsonPath("tasks[1].position").value(2))
        .andExpect(jsonPath("tasks[1].taskId").value(quizTask.getId().intValue()))
        .andExpect(jsonPath("tasks[1].taskType").value("TEST"))
        .andExpect(content().string(not(containsString("PRIVATE_JUDGE_INPUT"))));

    ContestRef ref = latestContest(creator);
    org.assertj.core.api.Assertions.assertThat(ref.token()).hasSizeGreaterThanOrEqualTo(32)
        .matches("[A-Za-z0-9_-]+");

    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(outsider)))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/contests").with(as(outsider)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(0)));
    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("inviteToken").value(ref.token()))
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))));

    mvc.perform(post("/api/contests/join/{token}", ref.token()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("isCreator").value(false))
        .andExpect(jsonPath("inviteToken").doesNotExist())
        .andExpect(jsonPath("participantCount").value(2));
    mvc.perform(post("/api/contests/join/{token}", ref.token()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("participantCount").value(2));
    mvc.perform(post("/api/contests/join/{token}", "missing-invite").with(as(member)))
        .andExpect(status().isNotFound());

    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("inviteToken").doesNotExist())
        .andExpect(jsonPath("participantCount").value(2));
    mvc.perform(get("/api/contests").with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)))
        .andExpect(jsonPath("$[0].inviteToken").doesNotExist());
  }

  @Test
  void rejectsInvalidContestPayloads() throws Exception {
    String startAt = Instant.now().plus(Duration.ofHours(1)).truncatedTo(ChronoUnit.SECONDS).toString();
    List<Long> fourteen = LongStream.rangeClosed(1, 14).boxed().toList();
    List<String> invalidBodies = List.of(
        contestBody(startAt, 60, List.of()),
        contestBody(startAt, 60, fourteen),
        contestBody(startAt, 60, List.of(codeTask.getId(), codeTask.getId())),
        contestBody(startAt, 14, List.of(codeTask.getId())),
        contestBody(startAt, 1441, List.of(codeTask.getId())),
        contestBody("not-a-date", 60, List.of(codeTask.getId())),
        contestBody(startAt, 60, List.of(unpublishedTask.getId())),
        contestBody(startAt, 60, List.of(paidTask.getId())),
        contestBody(startAt, 60, List.of(starsPaidTask.getId())),
        contestBody(startAt, 60, List.of(codeTask.getId(), paidTask.getId())),
        contestBody(startAt, 60, List.of(999999999L)),
        contestBody("", 60, List.of(codeTask.getId())),
        "{\"title\":\"" + "x".repeat(201) + "\",\"startAt\":\"" + startAt
            + "\",\"durationMinutes\":60,\"taskIds\":[" + codeTask.getId() + "]}");
    for (String body : invalidBodies) {
      mvc.perform(post("/api/contests").with(as(creator))
          .contentType(MediaType.APPLICATION_JSON).content(body))
          .andExpect(status().isBadRequest());
    }
  }

  @Test
  void hidesTasksAndBlocksSubmissionsBeforeStart() throws Exception {
    String startAt = Instant.now().plus(Duration.ofMinutes(10)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, startAt, 60,
        List.of(codeTask.getId(), quizTask.getId(), numericTask.getId()));

    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("status").value("UPCOMING"));
    mvc.perform(get("/api/contests/{id}/tasks/1", ref.id()).with(as(creator)))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests/{id}/tasks/1/submissions", ref.id()).with(as(creator))
        .header("Idempotency-Key", "before-start")
        .contentType(MediaType.APPLICATION_JSON).content(codePayload()))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests/{id}/tasks/3/answers", ref.id()).with(as(creator))
        .contentType(MediaType.APPLICATION_JSON).content("{\"numericAnswer\":\"777\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests/{id}/tasks/1/runs", ref.id()).with(as(creator))
        .contentType(MediaType.APPLICATION_JSON).content(runPayload()))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("status").value("UPCOMING"))
        .andExpect(jsonPath("entries", hasSize(1)));
    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select count(*) from submissions where contest_id = ?", Long.class, ref.id())).isZero();
  }

  @Test
  void allowsSolvingAfterEndButLateAttemptsAreNotRankedAndNeverChangeRating() throws Exception {
    String startAt = Instant.now().minus(Duration.ofMinutes(120)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, startAt, 60,
        List.of(codeTask.getId(), quizTask.getId(), numericTask.getId()));
    join(ref, member);

    long ratingRowsBefore = jdbc.queryForObject("select count(*) from user_task_rating", Long.class);
    long creatorRatingBefore = ratings.totalRating(creator.getId());
    long memberRatingBefore = ratings.totalRating(member.getId());

    mvc.perform(get("/api/contests/{id}/tasks/1", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("taskType").value("CODE"))
        .andExpect(jsonPath("statementMd").value("Solve code"))
        .andExpect(jsonPath("language").value("CPP23"))
        .andExpect(jsonPath("testCases").doesNotExist())
        .andExpect(jsonPath("correctOptionIndexes").doesNotExist())
        .andExpect(jsonPath("correctNumericAnswer").doesNotExist())
        .andExpect(content().string(not(containsString("PRIVATE_JUDGE_INPUT"))))
        .andExpect(content().string(not(containsString("PRIVATE_PASSWORD"))))
        .andExpect(content().string(not(containsString("@example.test"))));
    mvc.perform(get("/api/contests/{id}/tasks/2", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("options", hasSize(2)))
        .andExpect(jsonPath("multipleAnswersAllowed").value(false))
        .andExpect(jsonPath("correctOptionIndexes").doesNotExist());
    mvc.perform(get("/api/contests/{id}/tasks/3", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("correctNumericAnswer").doesNotExist());
    mvc.perform(get("/api/contests/{id}/tasks/4", ref.id()).with(as(member)))
        .andExpect(status().isNotFound());

    mvc.perform(post("/api/contests/{id}/tasks/1/submissions", ref.id()).with(as(member))
        .header("Idempotency-Key", "late-code")
        .contentType(MediaType.APPLICATION_JSON).content(codePayload()))
        .andExpect(status().isAccepted())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("status").value("QUEUED"))
        .andExpect(jsonPath("id").isString());
    mvc.perform(post("/api/contests/{id}/tasks/3/answers", ref.id()).with(as(member))
        .contentType(MediaType.APPLICATION_JSON).content("{\"numericAnswer\":\"777\"}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("verdict").value("AC"))
        .andExpect(jsonPath("awardedRating").value(0))
        .andExpect(jsonPath("contestId").value((int) ref.id()));
    mvc.perform(post("/api/contests/{id}/tasks/2/answers", ref.id()).with(as(member))
        .contentType(MediaType.APPLICATION_JSON).content("{\"selectedOptionIndexes\":[0]}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("verdict").value("WA"))
        .andExpect(jsonPath("awardedRating").value(0));

    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select counts_for_progress from submissions where contest_id = ? and user_id = ? and task_id = ?",
        Boolean.class, ref.id(), member.getId(), codeTask.getId())).isFalse();
    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select counts_for_progress from submissions where contest_id = ? and user_id = ? and task_id = ?",
        Boolean.class, ref.id(), member.getId(), numericTask.getId())).isFalse();
    org.assertj.core.api.Assertions.assertThat(ratings.totalRating(creator.getId()))
        .isEqualTo(creatorRatingBefore);
    org.assertj.core.api.Assertions.assertThat(ratings.totalRating(member.getId()))
        .isEqualTo(memberRatingBefore).isZero();
    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select count(*) from user_task_rating", Long.class)).isEqualTo(ratingRowsBefore);

    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("status").value("ENDED"))
        .andExpect(jsonPath("entries", hasSize(2)))
        .andExpect(jsonPath("entries[0].solved").value(0))
        .andExpect(jsonPath("entries[0].penaltyMinutes").value(0))
        .andExpect(jsonPath("me.username").value(member.getUsername()))
        .andExpect(jsonPath("me.solved").value(0))
        .andExpect(jsonPath("me.penaltyMinutes").value(0));
  }

  @Test
  void leaderboardScoresOnlyWindowSubmissionsAndSortsBySolvedPenaltyUsername() throws Exception {
    Instant startInstant = Instant.now().minus(Duration.ofHours(3)).truncatedTo(ChronoUnit.SECONDS);
    String startAt = startInstant.toString();
    ContestRef ref = createContest(creator, startAt, 240,
        List.of(codeTask.getId(), quizTask.getId(), numericTask.getId()));
    join(ref, member);
    join(ref, third);
    join(ref, fourth);

    LocalDateTime start = LocalDateTime.ofInstant(startInstant, ZoneId.systemDefault());
    // creator: code WA(+5) AC(+35) AC(+40), quiz AC(+10) => 2 solved, 35+20+10 = 65
    insertSubmission(ref.id(), creator, codeTask, Verdict.WA, start.plusMinutes(5));
    insertSubmission(ref.id(), creator, codeTask, Verdict.AC, start.plusMinutes(35));
    insertSubmission(ref.id(), creator, codeTask, Verdict.AC, start.plusMinutes(40));
    insertSubmission(ref.id(), creator, quizTask, Verdict.AC, start.plusMinutes(10));
    // third: code WA(+1) WA(+2) AC(+15), quiz AC(+50) => 2 solved, 15+40+50 = 105
    insertSubmission(ref.id(), third, codeTask, Verdict.WA, start.plusMinutes(1));
    insertSubmission(ref.id(), third, codeTask, Verdict.WA, start.plusMinutes(2));
    insertSubmission(ref.id(), third, codeTask, Verdict.AC, start.plusMinutes(15));
    insertSubmission(ref.id(), third, quizTask, Verdict.AC, start.plusMinutes(50));
    // fourth: code AC(+20) => 1 solved, 20
    insertSubmission(ref.id(), fourth, codeTask, Verdict.AC, start.plusMinutes(20));
    // member: code AC(+20) => 1 solved, 20; numeric AC after end(+250) is not counted.
    insertSubmission(ref.id(), member, codeTask, Verdict.AC, start.plusMinutes(20));
    insertSubmission(ref.id(), member, numericTask, Verdict.AC, start.plusMinutes(250));
    // outsider is not a participant and must not appear.
    insertSubmission(ref.id(), outsider, codeTask, Verdict.AC, start.plusMinutes(10));

    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("status").value("ACTIVE"))
        .andExpect(jsonPath("entries", hasSize(4)))
        .andExpect(jsonPath("entries[0].rank").value(1))
        .andExpect(jsonPath("entries[0].username").value(creator.getUsername()))
        .andExpect(jsonPath("entries[0].solved").value(2))
        .andExpect(jsonPath("entries[0].penaltyMinutes").value(65))
        .andExpect(jsonPath("entries[1].rank").value(2))
        .andExpect(jsonPath("entries[1].username").value(third.getUsername()))
        .andExpect(jsonPath("entries[1].solved").value(2))
        .andExpect(jsonPath("entries[1].penaltyMinutes").value(105))
        .andExpect(jsonPath("entries[2].rank").value(3))
        .andExpect(jsonPath("entries[2].username").value(fourth.getUsername()))
        .andExpect(jsonPath("entries[2].solved").value(1))
        .andExpect(jsonPath("entries[2].penaltyMinutes").value(20))
        .andExpect(jsonPath("entries[3].rank").value(4))
        .andExpect(jsonPath("entries[3].username").value(member.getUsername()))
        .andExpect(jsonPath("entries[3].solved").value(1))
        .andExpect(jsonPath("entries[3].penaltyMinutes").value(20))
        .andExpect(jsonPath("me.username").value(creator.getUsername()))
        .andExpect(jsonPath("me.solved").value(2))
        .andExpect(jsonPath("me.penaltyMinutes").value(65))
        .andExpect(content().string(not(containsString("PRIVATE_"))))
        .andExpect(content().string(not(containsString("@example.test"))));

    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("me.rank").value(4))
        .andExpect(jsonPath("me.username").value(member.getUsername()))
        .andExpect(jsonPath("me.solved").value(1))
        .andExpect(jsonPath("me.penaltyMinutes").value(20));
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(outsider)))
        .andExpect(status().isForbidden());
  }

  @Test
  void contestRunsAreAvailableForFreeContestTasksAndRespectCodeTaskLimits() throws Exception {
    String startAt = Instant.now().minus(Duration.ofMinutes(10)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, startAt, 60,
        List.of(codeTask.getId(), numericTask.getId()));
    join(ref, member);

    mvc.perform(post("/api/contests/{id}/tasks/1/runs", ref.id()).with(as(member))
        .contentType(MediaType.APPLICATION_JSON).content(runPayload()))
        .andExpect(status().isAccepted())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("status").value("QUEUED"));
    verify(runStore).enqueue(org.mockito.ArgumentMatchers.argThat(job ->
        job.taskId() == codeTask.getId() && job.userId() == member.getId()
            && job.tests().equals(List.of(new com.qlc.shared.runs.CodeRunJob.TestCase("", null)))));

    mvc.perform(post("/api/contests/{id}/tasks/2/runs", ref.id()).with(as(member))
        .contentType(MediaType.APPLICATION_JSON).content(runPayload()))
        .andExpect(status().isBadRequest());
    mvc.perform(post("/api/contests/{id}/tasks/1/runs", ref.id()).with(as(outsider))
        .contentType(MediaType.APPLICATION_JSON).content(runPayload()))
        .andExpect(status().isForbidden());
  }

  @Test
  void jurySeesSubmissionsAllowsOnlyCreatorWhenEnabled() throws Exception {
    String startAt = Instant.now().minus(Duration.ofMinutes(10)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, contestBody(startAt, 60,
        List.of(codeTask.getId(), quizTask.getId(), numericTask.getId()), true, true));
    join(ref, member);
    LocalDateTime base = LocalDateTime.now().minusMinutes(5);
    String codeSource = "int main() { return 0; } // contest source";
    insertContestAttempt(ref.id(), member, codeTask, "CPP23", codeSource, null,
        "FINISHED", Verdict.AC, 15L, 1024L, base);
    insertContestAttempt(ref.id(), member, numericTask, null, null, "777",
        "FINISHED", Verdict.AC, null, null, base.plusSeconds(1));

    mvc.perform(get("/api/contests/{id}/submissions", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("$", hasSize(2)))
        .andExpect(jsonPath("$[0].username").value(member.getUsername()))
        .andExpect(jsonPath("$[0].taskPosition").value(3))
        .andExpect(jsonPath("$[0].taskId").value(numericTask.getId().intValue()))
        .andExpect(jsonPath("$[0].submittedAnswer").value("777"))
        .andExpect(jsonPath("$[0].sourceCode").doesNotExist())
        .andExpect(jsonPath("$[0].language").doesNotExist())
        .andExpect(jsonPath("$[0].status").value("FINISHED"))
        .andExpect(jsonPath("$[0].verdict").value("AC"))
        .andExpect(jsonPath("$[1].username").value(member.getUsername()))
        .andExpect(jsonPath("$[1].taskPosition").value(1))
        .andExpect(jsonPath("$[1].taskId").value(codeTask.getId().intValue()))
        .andExpect(jsonPath("$[1].language").value("CPP23"))
        .andExpect(jsonPath("$[1].sourceCode").value(codeSource))
        .andExpect(jsonPath("$[1].submittedAnswer").doesNotExist())
        .andExpect(jsonPath("$[1].executionTime").value(15))
        .andExpect(jsonPath("$[1].memoryUsed").value(1024))
        .andExpect(jsonPath("$[1].createdAt").exists())
        .andExpect(content().string(not(containsString("PRIVATE_JUDGE_INPUT"))))
        .andExpect(content().string(not(containsString("PRIVATE_PASSWORD"))))
        .andExpect(content().string(not(containsString("@example.test"))));

    mvc.perform(get("/api/contests/{id}/submissions", ref.id()).with(as(member)))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/contests/{id}/submissions", ref.id()).with(as(outsider)))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/contests/{id}/submissions", ref.id()))
        .andExpect(status().isUnauthorized());

    ContestRef hidden = createContest(creator, contestBody(startAt, 60,
        List.of(codeTask.getId()), false, true));
    mvc.perform(get("/api/contests/{id}/submissions", hidden.id()).with(as(creator)))
        .andExpect(status().isForbidden());
  }

  @Test
  void organizerParticipatesTrueAddsCreatorToLeaderboardAndAllowsSubmissions() throws Exception {
    String startAt = Instant.now().minus(Duration.ofMinutes(10)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, contestBody(startAt, 60,
        List.of(codeTask.getId(), numericTask.getId()), false, true));

    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("jurySeesSubmissions").value(false))
        .andExpect(jsonPath("organizerParticipates").value(true))
        .andExpect(jsonPath("participantCount").value(1));
    mvc.perform(post("/api/contests/{id}/tasks/1/submissions", ref.id()).with(as(creator))
        .header("Idempotency-Key", "organizer-code")
        .contentType(MediaType.APPLICATION_JSON).content(codePayload()))
        .andExpect(status().isAccepted());
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("entries", hasSize(1)))
        .andExpect(jsonPath("entries[0].username").value(creator.getUsername()))
        .andExpect(jsonPath("me.username").value(creator.getUsername()));
  }

  @Test
  void organizerParticipatesFalseKeepsJuryOutOfLeaderboardAndBlocksSubmissions() throws Exception {
    String startAt = Instant.now().minus(Duration.ofMinutes(10)).truncatedTo(ChronoUnit.SECONDS).toString();
    ContestRef ref = createContest(creator, contestBody(startAt, 60,
        List.of(codeTask.getId(), numericTask.getId()), false, false));

    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("jurySeesSubmissions").value(false))
        .andExpect(jsonPath("organizerParticipates").value(false))
        .andExpect(jsonPath("participantCount").value(0));
    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select count(*) from contest_participants where contest_id = ? and user_id = ?",
        Long.class, ref.id(), creator.getId())).isZero();

    mvc.perform(get("/api/contests/{id}/tasks/1", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("statementMd").value("Solve code"));
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("status").value("ACTIVE"))
        .andExpect(jsonPath("entries", hasSize(0)))
        .andExpect(jsonPath("me").doesNotExist());

    mvc.perform(post("/api/contests/{id}/tasks/1/submissions", ref.id()).with(as(creator))
        .header("Idempotency-Key", "jury-not-participant")
        .contentType(MediaType.APPLICATION_JSON).content(codePayload()))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests/{id}/tasks/2/answers", ref.id()).with(as(creator))
        .contentType(MediaType.APPLICATION_JSON).content("{\"numericAnswer\":\"777\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/contests/{id}/tasks/1/runs", ref.id()).with(as(creator))
        .contentType(MediaType.APPLICATION_JSON).content(runPayload()))
        .andExpect(status().isForbidden());
    org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
        "select count(*) from submissions where contest_id = ?", Long.class, ref.id())).isZero();

    join(ref, member);
    mvc.perform(get("/api/contests/{id}", ref.id()).with(as(member)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("participantCount").value(1))
        .andExpect(jsonPath("organizerParticipates").value(false))
        .andExpect(jsonPath("jurySeesSubmissions").value(false));
    mvc.perform(post("/api/contests/{id}/tasks/2/answers", ref.id()).with(as(member))
        .contentType(MediaType.APPLICATION_JSON).content("{\"numericAnswer\":\"777\"}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("verdict").value("AC"));
    mvc.perform(get("/api/contests/{id}/leaderboard", ref.id()).with(as(creator)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("entries", hasSize(1)))
        .andExpect(jsonPath("entries[0].username").value(member.getUsername()))
        .andExpect(jsonPath("entries[0].solved").value(1))
        .andExpect(jsonPath("me").doesNotExist());
    mvc.perform(get("/api/contests/{id}/submissions", ref.id()).with(as(creator)))
        .andExpect(status().isForbidden());
  }

  private RequestPostProcessor as(User account) {
    return user(UserDetailsImpl.build(account));
  }

  private User account(String suffix) {
    User account = new User();
    account.setUsername(prefix + suffix);
    account.setEmail("PRIVATE_" + prefix + suffix + "@example.test");
    account.setPassword("PRIVATE_PASSWORD");
    account.setRole(Role.ROLE_USER);
    account.setRegistrationDate(LocalDateTime.now());
    em.persist(account);
    return account;
  }

  private void award(User account, int points) {
    jdbc.update("INSERT INTO user_task_rating (user_id, task_id, points, submission_id, awarded_at) "
        + "VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)", account.getId(), 999000L + points, points, UUID.randomUUID());
  }

  private String contestBody(String startAt, int duration, List<Long> taskIds) {
    return contestBody(startAt, duration, taskIds, null, null);
  }

  private String contestBody(String startAt, int duration, List<Long> taskIds,
      Boolean jurySeesSubmissions, Boolean organizerParticipates) {
    String ids = taskIds.stream().map(String::valueOf).collect(Collectors.joining(","));
    StringBuilder body = new StringBuilder("{\"title\":\"Contest title\","
        + "\"descriptionMd\":\"Contest description\","
        + "\"startAt\":\"" + startAt + "\",\"durationMinutes\":" + duration
        + ",\"taskIds\":[" + ids + "]");
    if (jurySeesSubmissions != null) {
      body.append(",\"jurySeesSubmissions\":").append(jurySeesSubmissions);
    }
    if (organizerParticipates != null) {
      body.append(",\"organizerParticipates\":").append(organizerParticipates);
    }
    return body.append("}").toString();
  }

  private ContestRef createContest(User who, String startAt, int duration, List<Long> taskIds) throws Exception {
    return createContest(who, contestBody(startAt, duration, taskIds));
  }

  private ContestRef createContest(User who, String body) throws Exception {
    mvc.perform(post("/api/contests").with(as(who))
        .contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isCreated());
    return latestContest(who);
  }

  private void insertContestAttempt(long contestId, User user, Task task, String language,
      String sourceCode, String submittedAnswer, String status, Verdict verdict,
      Long executionTime, Long memoryUsed, LocalDateTime createdAt) {
    jdbc.update("""
        INSERT INTO submissions (id, version, task_id, user_id, language, source_code, submitted_answer,
          status, verdict, counts_for_progress, execution_time, memory_used, created_at, retry_count, contest_id)
        VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, FALSE, ?, ?, ?, 0, ?)
        """, UUID.randomUUID(), task.getId(), user.getId(), language, sourceCode, submittedAnswer,
        status, verdict == null ? null : verdict.name(), executionTime, memoryUsed, createdAt, contestId);
  }

  private ContestRef latestContest(User who) {
    var row = jdbc.queryForMap(
        "select id, invite_token from contests where created_by = ? order by id desc limit 1", who.getId());
    return new ContestRef(((Number) row.get("id")).longValue(), (String) row.get("invite_token"));
  }

  private void join(ContestRef ref, User account) throws Exception {
    mvc.perform(post("/api/contests/join/{token}", ref.token()).with(as(account)))
        .andExpect(status().isOk());
  }

  private void insertSubmission(long contestId, User user, Task task, Verdict verdict, LocalDateTime createdAt) {
    jdbc.update("""
        INSERT INTO submissions (id, version, task_id, user_id, language, source_code, status, verdict,
          counts_for_progress, created_at, retry_count, contest_id)
        VALUES (?, 1, ?, ?, NULL, NULL, 'FINISHED', ?, FALSE, ?, 0, ?)
        """, UUID.randomUUID(), task.getId(), user.getId(), verdict.name(), createdAt, contestId);
  }

  private String codePayload() {
    return "{\"language\":\"CPP23\",\"sourceCode\":\"int main() { return 0; }\"}";
  }

  private String runPayload() {
    return "{\"language\":\"CPP23\",\"sourceCode\":\"int main() { return 0; }\","
        + "\"tests\":[{\"input\":\"\",\"output\":null}]}";
  }

  private record ContestRef(long id, String token) {
  }
}
