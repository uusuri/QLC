package com.qlc.api.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

class ContestMigrationTest {
  @Test
  void createsContestSchemaConstraintsIndexesAndCascades() {
    var dataSource = new DriverManagerDataSource(
        "jdbc:h2:mem:contest-migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
    var db = new JdbcTemplate(dataSource);
    db.execute("create table users(id bigint primary key)");
    db.execute("create table submissions(id uuid primary key, user_id bigint, created_at timestamp)");

    new ResourceDatabasePopulator(new ClassPathResource("db/migration/V24__private_contests.sql")).execute(dataSource);
    new ResourceDatabasePopulator(new ClassPathResource("db/migration/V26__contest_jury_visibility.sql"))
        .execute(dataSource);

    db.update("insert into users values (1), (2)");
    String token = "invite-token-0123456789012345678901234567890123";
    db.update("insert into contests (title, description_md, invite_token, created_by, start_at, duration_minutes) "
        + "values ('Contest', 'Description', ?, 1, '2026-01-01 10:00:00', 60)", token);
    Long contestId = db.queryForObject("select id from contests where invite_token = ?", Long.class, token);
    assertThat(contestId).isNotNull();
    assertThat(db.queryForObject(
        "select jury_sees_submissions from contests where id = ?", Boolean.class, contestId)).isFalse();
    assertThat(db.queryForObject(
        "select organizer_participates from contests where id = ?", Boolean.class, contestId)).isTrue();
    assertThatThrownBy(() -> db.update(
        "insert into contests (title, invite_token, created_by, start_at, duration_minutes, jury_sees_submissions) "
            + "values ('Null jury flag', 'null-jury-token', 1, '2026-01-01 10:00:00', 60, NULL)"))
        .isInstanceOf(DataAccessException.class);
    db.update("insert into contests (title, description_md, invite_token, created_by, start_at, duration_minutes, "
        + "jury_sees_submissions, organizer_participates) "
        + "values ('Jury visible', NULL, 'jury-token-012345678901234567890123456789012345', 1, "
        + "'2026-01-01 10:00:00', 60, TRUE, FALSE)");
    assertThat(db.queryForObject(
        "select jury_sees_submissions from contests where title = 'Jury visible'", Boolean.class)).isTrue();
    assertThat(db.queryForObject(
        "select organizer_participates from contests where title = 'Jury visible'", Boolean.class)).isFalse();
    db.update("delete from contests where title = 'Jury visible'");

    db.update("insert into contest_tasks (contest_id, task_id, position) values (?, 10, 1)", contestId);
    db.update("insert into contest_tasks (contest_id, task_id, position) values (?, 11, 2)", contestId);
    db.update("insert into contest_participants (contest_id, user_id) values (?, 1)", contestId);
    db.update("insert into contest_participants (contest_id, user_id) values (?, 2)", contestId);

    UUID submissionId = UUID.randomUUID();
    db.update("insert into submissions (id, contest_id) values (?, ?)", submissionId, contestId);

    // Unique (contest_id, task_id).
    assertThatThrownBy(() -> db.update(
        "insert into contest_tasks (contest_id, task_id, position) values (?, 10, 3)", contestId))
        .isInstanceOf(DataAccessException.class);
    // position is 1..13.
    assertThatThrownBy(() -> db.update(
        "insert into contest_tasks (contest_id, task_id, position) values (?, 12, 14)", contestId))
        .isInstanceOf(DataAccessException.class);
    // duration is 15..1440.
    assertThatThrownBy(() -> db.update(
        "insert into contests (title, invite_token, created_by, start_at, duration_minutes) "
            + "values ('Too short', ?, 1, '2026-01-01 10:00:00', 14)", token + "x"))
        .isInstanceOf(DataAccessException.class);
    // invite_token is unique.
    assertThatThrownBy(() -> db.update(
        "insert into contests (title, invite_token, created_by, start_at, duration_minutes) "
            + "values ('Duplicate', ?, 1, '2026-01-01 10:00:00', 60)", token))
        .isInstanceOf(DataAccessException.class);
    // Composite primary key of contest_participants.
    assertThatThrownBy(() -> db.update(
        "insert into contest_participants (contest_id, user_id) values (?, 1)", contestId))
        .isInstanceOf(DataAccessException.class);

    assertThat(db.queryForObject(
        "select count(*) from information_schema.indexes where lower(index_name) = 'idx_contest_participants_user'",
        Long.class)).isPositive();
    assertThat(db.queryForObject(
        "select count(*) from information_schema.indexes where lower(index_name) = 'idx_submissions_contest_user_time'",
        Long.class)).isPositive();

    db.update("delete from contests where id = ?", contestId);
    assertThat(db.queryForObject("select count(*) from contests", Long.class)).isZero();
    assertThat(db.queryForObject("select count(*) from contest_tasks", Long.class)).isZero();
    assertThat(db.queryForObject("select count(*) from contest_participants", Long.class)).isZero();
    assertThat(db.queryForObject("select contest_id from submissions where id = ?", Long.class, submissionId))
        .isNull();

    // Removing a user cascades contests created by that user and their participations.
    db.update("insert into contests (title, invite_token, created_by, start_at, duration_minutes) "
        + "values ('Second', 'second-token-012345678901234567890123456789', 2, '2026-01-01 10:00:00', 60)");
    Long secondId = db.queryForObject("select id from contests where title = 'Second'", Long.class);
    db.update("insert into contest_participants (contest_id, user_id) values (?, 2)", secondId);
    db.update("delete from users where id = 2");
    assertThat(db.queryForObject("select count(*) from contests", Long.class)).isZero();
    assertThat(db.queryForObject("select count(*) from contest_participants", Long.class)).isZero();
  }
}
