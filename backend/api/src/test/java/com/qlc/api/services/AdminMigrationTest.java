package com.qlc.api.services;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AdminMigrationTest {
  @Test
  void addsBanColumnsAndCreatesOverridesWithCascade() {
    var source = new DriverManagerDataSource(
        "jdbc:h2:mem:admin-migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
    var db = new JdbcTemplate(source);
    db.execute("CREATE TABLE users (id BIGINT PRIMARY KEY)");
    db.update("INSERT INTO users VALUES (1),(2)");
    new ResourceDatabasePopulator(new ClassPathResource("db/migration/V25__admin_achievements_bans.sql")).execute(source);

    assertThat(db.queryForList("SELECT banned FROM users", Boolean.class)).containsOnly(false);
    assertThat(db.queryForList("SELECT ban_reason FROM users", String.class)).containsOnlyNulls();
    db.update("UPDATE users SET banned = TRUE, ban_reason = 'spam' WHERE id = 1");
    db.update("INSERT INTO user_achievement_overrides (user_id, achievement_code, granted) VALUES (1, 'Achievement-01', TRUE)");
    db.update("INSERT INTO user_achievement_overrides (user_id, achievement_code, granted) VALUES (1, 'Achievement-02', FALSE)");

    assertThat(db.queryForObject("SELECT banned FROM users WHERE id = 1", Boolean.class)).isTrue();
    assertThat(db.queryForObject("SELECT ban_reason FROM users WHERE id = 1", String.class)).isEqualTo("spam");
    assertThatThrownBy(() -> db.update(
        "INSERT INTO user_achievement_overrides (user_id, achievement_code, granted) VALUES (1, 'Achievement-01', FALSE)"))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(() -> db.update(
        "INSERT INTO user_achievement_overrides (user_id, achievement_code, granted) VALUES (99, 'Achievement-01', TRUE)"))
        .isInstanceOf(DataIntegrityViolationException.class);

    db.update("DELETE FROM users WHERE id = 1");
    assertThat(db.queryForObject("SELECT COUNT(*) FROM user_achievement_overrides", Long.class)).isZero();
    assertThat(db.queryForObject("SELECT COUNT(*) FROM users WHERE id = 2", Long.class)).isEqualTo(1L);
  }
}
