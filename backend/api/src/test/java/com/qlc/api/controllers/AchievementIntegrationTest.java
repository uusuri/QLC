package com.qlc.api.controllers;

import com.qlc.api.security.UserDetailsImpl;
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
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = { "app.profiles.activity.storage-zone=UTC",
    "spring.jpa.properties.hibernate.type.java_time_use_direct_jdbc=true" })
@ActiveProfiles("test")
@Transactional
class AchievementIntegrationTest {
  @Autowired EntityManager em;
  @Autowired WebApplicationContext context;
  MockMvc mvc;
  User learner;
  User other;

  @BeforeEach
  void fixture() {
    mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    learner = account("achievement-learner-" + UUID.randomUUID());
    other = account("achievement-other-" + UUID.randomUUID());
    Course course = new Course();
    course.setName("Achievements-" + UUID.randomUUID());
    course.setDescription("Test");
    course.setPrice(BigDecimal.ZERO);
    course.setPriceInStars(BigDecimal.ZERO);
    em.persist(course);
    Module module = new Module();
    module.setCourse(course);
    module.setName("Module");
    module.setDescription("Test");
    em.persist(module);
    Lesson lesson = new Lesson();
    lesson.setModule(module);
    lesson.setName("Lesson");
    lesson.setDescription("Test");
    em.persist(lesson);
    Task solved = task(lesson, "Solved task");
    task(lesson, "Unsolved task");
    attempt(learner, solved, LocalDate.of(2026, 1, 1));
    em.flush();
  }

  @Test
  void meRequiresAuthAndReturnsAllThirtyItemsWithoutPrivateData() throws Exception {
    mvc.perform(get("/api/users/me/achievements")).andExpect(status().isUnauthorized());

    mvc.perform(get("/api/users/me/achievements").param("userId", other.getId().toString())
        .with(user(UserDetailsImpl.build(learner))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("earned").value(2))
        .andExpect(jsonPath("total").value(30))
        .andExpect(jsonPath("items", hasSize(30)))
        .andExpect(jsonPath("items[0].code").value("Achievement-01"))
        .andExpect(jsonPath("items[0].title").value("Первая тема"))
        .andExpect(jsonPath("items[0].description").value("Прочитана первая тема курса."))
        .andExpect(jsonPath("items[0].category").value("Теория"))
        .andExpect(jsonPath("items[0].icon").value("Achievement-01"))
        .andExpect(jsonPath("items[0].earned").value(true))
        .andExpect(jsonPath("items[1].code").value("Achievement-02"))
        .andExpect(jsonPath("items[1].earned").value(true))
        .andExpect(jsonPath("items[2].code").value("Achievement-03"))
        .andExpect(jsonPath("items[2].earned").value(false))
        .andExpect(jsonPath("items[29].code").value("Achievement-30"))
        .andExpect(jsonPath("items[29].earned").value(false))
        .andExpect(jsonPath("email").doesNotExist())
        .andExpect(jsonPath("password").doesNotExist())
        .andExpect(jsonPath("username").doesNotExist())
        .andExpect(jsonPath("sourceCode").doesNotExist())
        .andExpect(jsonPath("items[*].email").doesNotExist())
        .andExpect(jsonPath("items[*].sourceCode").doesNotExist())
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
            .string(not(containsString("PRIVATE_"))));
  }

  @Test
  void publicAchievementsFollowProfilePrivacyAndOwnerCanAlwaysRead() throws Exception {
    String publicPath = "/api/users/profiles/{username}/achievements";
    mvc.perform(get(publicPath, other.getUsername()))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("earned").value(0))
        .andExpect(jsonPath("total").value(30))
        .andExpect(jsonPath("items", hasSize(30)))
        .andExpect(jsonPath("items[0].earned").value(false))
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
            .string(not(containsString("PRIVATE_"))));
    mvc.perform(get(publicPath, other.getUsername()).with(user(UserDetailsImpl.build(other))))
        .andExpect(status().isOk());

    learner.setPrivateProfile(true);
    em.flush();

    mvc.perform(get(publicPath, learner.getUsername()))
        .andExpect(status().isForbidden());
    mvc.perform(get(publicPath, learner.getUsername()).with(user(UserDetailsImpl.build(other))))
        .andExpect(status().isForbidden());
    mvc.perform(get(publicPath, learner.getUsername()).with(user(UserDetailsImpl.build(learner))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("earned").value(2))
        .andExpect(jsonPath("total").value(30));

    learner.setPrivateProfile(false);
    em.flush();
    mvc.perform(get(publicPath, learner.getUsername()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("earned").value(2));
    mvc.perform(get(publicPath, learner.getUsername()).with(user(UserDetailsImpl.build(other))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("earned").value(2));
  }

  @Test
  void unknownProfilesReturnNotFoundAndResponsesDoNotLeakAccountData() throws Exception {
    String unknown = "achievement-missing-" + UUID.randomUUID();
    mvc.perform(get("/api/users/profiles/{username}/achievements", unknown))
        .andExpect(status().isNotFound());
    mvc.perform(get("/api/users/profiles/{username}/achievements", unknown)
        .with(user(UserDetailsImpl.build(learner))))
        .andExpect(status().isNotFound());
    mvc.perform(get("/api/users/profiles/{username}/achievements", learner.getUsername()))
        .andExpect(status().isOk())
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
            .string(not(containsString("PRIVATE_"))))
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
            .string(not(containsString("PRIVATE_SOURCE"))))
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
            .string(not(containsString("@example.test"))));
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

  private Task task(Lesson lesson, String name) {
    CodeTask task = new CodeTask();
    task.setLesson(lesson);
    task.setStatementMd(name);
    em.persist(task);
    return task;
  }

  private void attempt(User account, Task task, LocalDate day) {
    Submission submission = new Submission();
    submission.setUser(account);
    submission.setTask(task);
    submission.setSourceCode("PRIVATE_SOURCE");
    submission.setStatus(SubmissionStatus.FINISHED);
    submission.setVerdict(Verdict.AC);
    submission.setCountsForProgress(true);
    em.persist(submission);
    submission.setCreatedAt(day.atTime(12, 0));
  }
}
