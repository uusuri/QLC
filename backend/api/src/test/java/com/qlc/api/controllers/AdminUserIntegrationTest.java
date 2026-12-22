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
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = { "app.profiles.activity.storage-zone=UTC",
    "spring.jpa.properties.hibernate.type.java_time_use_direct_jdbc=true" })
@ActiveProfiles("test")
@Transactional
class AdminUserIntegrationTest {
  private static final String PASSWORD = "password123";

  @Autowired EntityManager em;
  @Autowired WebApplicationContext context;
  @Autowired PasswordEncoder passwordEncoder;
  MockMvc mvc;
  ObjectMapper mapper = new ObjectMapper();
  User admin;
  User target;
  User other;

  @BeforeEach
  void fixture() {
    mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    admin = account("admin-" + UUID.randomUUID(), Role.ROLE_ADMIN);
    target = account("target-" + UUID.randomUUID(), Role.ROLE_USER);
    other = account("other-" + UUID.randomUUID(), Role.ROLE_USER);
    em.flush();
  }

  @Test
  void adminEndpointsRequireAdminRoleAndAreNotCached() throws Exception {
    String search = "/api/admin/users/search?q=admin";
    String achievements = "/api/admin/users/" + target.getId() + "/achievements";
    String override = "/api/admin/users/" + target.getId() + "/achievements/Achievement-01";
    String ban = "/api/admin/users/" + target.getId() + "/ban";

    for (var request : List.of(get(search), get(achievements),
        put(override).contentType(MediaType.APPLICATION_JSON).content("{\"granted\":true}"),
        put(ban).contentType(MediaType.APPLICATION_JSON).content("{\"banned\":true}"))) {
      mvc.perform(request).andExpect(status().isUnauthorized());
    }
    for (var request : List.of(get(search), get(achievements),
        put(override).contentType(MediaType.APPLICATION_JSON).content("{\"granted\":true}"),
        put(ban).contentType(MediaType.APPLICATION_JSON).content("{\"banned\":true}"))) {
      mvc.perform(request.with(user(UserDetailsImpl.build(target)))).andExpect(status().isForbidden());
    }

    mvc.perform(get(search).with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))));
    mvc.perform(get(achievements).with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("userId").value(target.getId().intValue()))
        .andExpect(jsonPath("username").value(target.getUsername()))
        .andExpect(jsonPath("items", hasSize(30)))
        .andExpect(jsonPath("items[0].code").value("Achievement-01"))
        .andExpect(jsonPath("items[29].code").value("Achievement-30"))
        .andExpect(jsonPath("items[0].override").value(nullValue()));
  }

  @Test
  void searchFindsUsernameAndEmailWithLimitsOrderingAndBanFields() throws Exception {
    String prefix = "zzsearch" + UUID.randomUUID().toString().substring(0, 6);
    User first = account(prefix + "alpha", Role.ROLE_USER);
    first.setEmail("one-" + prefix + "@example.test");
    User second = account(prefix + "bravo", Role.ROLE_USER);
    second.setEmail("two-" + prefix + "@example.test");
    User emailOnly = account("person-" + prefix, Role.ROLE_USER);
    emailOnly.setEmail(prefix + "mail@example.test");
    emailOnly.setBanned(true);
    emailOnly.setBanReason("test reason");
    em.flush();

    mvc.perform(get("/api/admin/users/search").param("q", prefix)
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("$", hasSize(3)))
        .andExpect(jsonPath("$[0].username").value("person-" + prefix))
        .andExpect(jsonPath("$[0].email").value(prefix + "mail@example.test"))
        .andExpect(jsonPath("$[0].role").value("ROLE_USER"))
        .andExpect(jsonPath("$[0].banned").value(true))
        .andExpect(jsonPath("$[0].banReason").value("test reason"))
        .andExpect(jsonPath("$[1].username").value(prefix + "alpha"))
        .andExpect(jsonPath("$[1].banned").value(false))
        .andExpect(jsonPath("$[1].banReason").value(nullValue()))
        .andExpect(jsonPath("$[1]", hasKey("banReason")))
        .andExpect(jsonPath("$[2].username").value(prefix + "bravo"))
        .andExpect(content().string(not(containsString("password"))));

    mvc.perform(get("/api/admin/users/search").param("q", "x")
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/admin/users/search").param("q", " ")
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isBadRequest());

    String limitPrefix = "zzlimit" + UUID.randomUUID().toString().substring(0, 6);
    for (int i = 0; i < 22; i++) {
      account(limitPrefix + "%02d".formatted(i), Role.ROLE_USER);
    }
    em.flush();
    List<String> expected = new ArrayList<>();
    for (int i = 0; i < 20; i++) {
      expected.add(limitPrefix + "%02d".formatted(i));
    }
    mvc.perform(get("/api/admin/users/search").param("q", limitPrefix)
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(20)))
        .andExpect(jsonPath("$[*].username", org.hamcrest.Matchers.contains(expected.toArray(String[]::new))));
  }

  @Test
  void banUnbanRevokesJwtBlocksLoginAndCannotBanSelf() throws Exception {
    Integer authVersionBefore = jdbcAuthVersion(target.getId());
    String oldToken = login(target.getUsername());

    mvc.perform(put("/api/admin/users/{id}/ban", target.getId())
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"banned\":true,\"reason\":\"  spam  \"}"))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("id").value(target.getId().intValue()))
        .andExpect(jsonPath("username").value(target.getUsername()))
        .andExpect(jsonPath("email").value(target.getEmail()))
        .andExpect(jsonPath("role").value("ROLE_USER"))
        .andExpect(jsonPath("banned").value(true))
        .andExpect(jsonPath("banReason").value("spam"))
        .andExpect(jsonPath("password").doesNotExist());

    assertThat(jdbcAuthVersion(target.getId())).isEqualTo(authVersionBefore + 1);
    assertThat(jdbcBoolean("SELECT banned FROM users WHERE id = ?", target.getId())).isTrue();
    assertThat(jdbcString("SELECT ban_reason FROM users WHERE id = ?", target.getId())).isEqualTo("spam");
    em.clear();

    mvc.perform(post("/api/auth/login")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"" + target.getUsername() + "\",\"password\":\"" + PASSWORD + "\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("message").value(containsString("заблокирован")));

    mvc.perform(get("/api/users/me/achievements").header("Authorization", "Bearer " + oldToken))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + oldToken))
        .andExpect(status().isUnauthorized());

    mvc.perform(put("/api/admin/users/{id}/ban", target.getId())
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"banned\":false,\"reason\":\"ignored\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("banned").value(false))
        .andExpect(jsonPath("banReason").value(nullValue()))
        .andExpect(content().string(containsString("\"banReason\":null")));
    assertThat(jdbcString("SELECT ban_reason FROM users WHERE id = ?", target.getId())).isNull();

    mvc.perform(post("/api/auth/login")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"" + target.getUsername() + "\",\"password\":\"" + PASSWORD + "\"}"))
        .andExpect(status().isOk());
    // The pre-ban token remains revoked because auth_version was bumped.
    mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + oldToken))
        .andExpect(status().isUnauthorized());

    mvc.perform(put("/api/admin/users/{id}/ban", admin.getId())
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"banned\":true,\"reason\":\"self\"}"))
        .andExpect(status().isBadRequest());
    assertThat(jdbcBoolean("SELECT banned FROM users WHERE id = ?", admin.getId())).isFalse();

    mvc.perform(put("/api/admin/users/{id}/ban", 999999999L)
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"banned\":true}"))
        .andExpect(status().isNotFound());
  }

  @Test
  void achievementOverridesAffectAdminAndPublicViews() throws Exception {
    Lesson lesson = createCourseWithSolvedTask(target);
    em.flush();

    mvc.perform(get("/api/admin/users/{id}/achievements", target.getId())
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[0].earned").value(true))
        .andExpect(jsonPath("items[0].override").value(nullValue()))
        .andExpect(jsonPath("items[1].earned").value(true))
        .andExpect(jsonPath("items[2].earned").value(false));

    mvc.perform(put("/api/admin/users/{id}/achievements/{code}", target.getId(), "Achievement-02")
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"granted\":false}"))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(header().stringValues("Vary", hasItem(containsString("Authorization"))))
        .andExpect(jsonPath("items[1].earned").value(false))
        .andExpect(jsonPath("items[1].override").value("revoked"));
    mvc.perform(get("/api/users/profiles/{username}/achievements", target.getUsername()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("earned").value(1))
        .andExpect(jsonPath("items[1].earned").value(false))
        .andExpect(jsonPath("items[1].override").doesNotExist());
    mvc.perform(get("/api/users/me/achievements")
        .with(user(UserDetailsImpl.build(target))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[1].earned").value(false));

    mvc.perform(put("/api/admin/users/{id}/achievements/{code}", target.getId(), "Achievement-03")
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"granted\":true}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[2].earned").value(true))
        .andExpect(jsonPath("items[2].override").value("granted"));
    mvc.perform(get("/api/users/profiles/{username}/achievements", target.getUsername()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[2].earned").value(true))
        .andExpect(jsonPath("earned").value(2));

    mvc.perform(put("/api/admin/users/{id}/achievements/{code}", target.getId(), "Achievement-02")
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"granted\":null}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[1].earned").value(true))
        .andExpect(jsonPath("items[1].override").value(nullValue()));
    mvc.perform(get("/api/users/profiles/{username}/achievements", target.getUsername()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("items[1].earned").value(true))
        .andExpect(jsonPath("items[*].override").doesNotExist());

    mvc.perform(put("/api/admin/users/{id}/achievements/{code}", target.getId(), "Achievement-99")
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"granted\":true}"))
        .andExpect(status().isNotFound());
    mvc.perform(get("/api/admin/users/{id}/achievements", 999999999L)
        .with(user(UserDetailsImpl.build(admin))))
        .andExpect(status().isNotFound());
    mvc.perform(put("/api/admin/users/{id}/achievements/{code}", 999999999L, "Achievement-01")
        .with(user(UserDetailsImpl.build(admin)))
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"granted\":true}"))
        .andExpect(status().isNotFound());
    for (String invalid : List.of("{}", "{\"granted\":\"yes\"}")) {
      mvc.perform(put("/api/admin/users/{id}/achievements/{code}", target.getId(), "Achievement-01")
          .with(user(UserDetailsImpl.build(admin)))
          .contentType(MediaType.APPLICATION_JSON)
          .content(invalid))
          .andExpect(status().isBadRequest());
    }
  }

  private Lesson createCourseWithSolvedTask(User account) {
    Course course = new Course();
    course.setName("Admin achievements-" + UUID.randomUUID());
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
    Task solved = task(lesson, "Solved");
    task(lesson, "Unsolved");
    Submission submission = new Submission();
    submission.setUser(account);
    submission.setTask(solved);
    submission.setSourceCode("PRIVATE_SOURCE");
    submission.setStatus(SubmissionStatus.FINISHED);
    submission.setVerdict(Verdict.AC);
    submission.setCountsForProgress(true);
    em.persist(submission);
    submission.setCreatedAt(LocalDateTime.of(2026, 1, 1, 12, 0));
    return lesson;
  }

  private Task task(Lesson lesson, String name) {
    CodeTask task = new CodeTask();
    task.setLesson(lesson);
    task.setStatementMd(name);
    em.persist(task);
    return task;
  }

  private User account(String username, Role role) {
    User account = new User();
    account.setUsername(username);
    account.setEmail(username + "@example.test");
    account.setPassword(passwordEncoder.encode(PASSWORD));
    account.setRole(role);
    account.setRegistrationDate(LocalDateTime.now());
    em.persist(account);
    return account;
  }

  private String login(String username) throws Exception {
    MvcResult result = mvc.perform(post("/api/auth/login")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\"}"))
        .andExpect(status().isOk())
        .andReturn();
    return mapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
  }

  private Integer jdbcAuthVersion(Long userId) {
    return jdbc.queryForObject("SELECT auth_version FROM users WHERE id = ?", Integer.class, userId);
  }

  private Boolean jdbcBoolean(String sql, Long userId) {
    return jdbc.queryForObject(sql, Boolean.class, userId);
  }

  private String jdbcString(String sql, Long userId) {
    return jdbc.queryForObject(sql, String.class, userId);
  }

  @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
}
